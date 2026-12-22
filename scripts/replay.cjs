const fs = require('node:fs')
const {gunzipSync} = require('node:zlib')
const path = require('node:path')

// Copy only modified branches, so earlier frames remain available for seeking.
function patch(old, delta) {
  if ('s' in delta) return delta.s
  if ('o' in delta) {
    const next = {...old}
    for (const key of delta.d || []) delete next[key]
    for (const [key, change] of Object.entries(delta.o)) {
      Object.defineProperty(next, key, {value: patch(old?.[key], change),
        enumerable:true, writable:true, configurable:true})
    }
    return next
  }
  if ('a' in delta) {
    const byId = new Map(old.map(item => [item.id, item]))
    return delta.a.map(entry => {
      if ('v' in entry) return entry.v
      if (!byId.has(entry.id)) throw Error('Missing id ' + entry.id)
      const prev = byId.get(entry.id)
      return entry.p ? patch(prev, entry.p) : prev
    })
  }
  throw Error('Unknown patch')
}

function decode(rows) {
  const [meta,...records] = rows
  if (meta.format !== 'endstep-replay' || meta.formatVersion !== 1) throw Error('Expected Endstep v1')
  const frames = [], events = []
  let state
  for (const row of records) {
    const {k,t} = row
    if (k === 'event') events.push([t,row.event.message || row.event.type])
    if (k === 'key') state = row.state
    else if (k === 'diff') state = patch(state,row.patch)
    else continue
    frames.push({t,state,eventCount:events.length})
  }
  return {meta,frames,events}
}

function render(rows,out) {
  const template = fs.readFileSync(path.join(__dirname,'viewer.html'),'utf8')
  const data = JSON.stringify(rows).replaceAll('<','\\u003c')
  const html = template.replace('/*REPLAY*/',()=>[patch,decode].join('\n')+'\nconst replay = decode('+data+')')
  fs.writeFileSync(out,html)
}
if (require.main === module) {
  const [, ,file, time] = process.argv
  if (!file) throw Error('Usage: node replay.cjs file.esreplay [milliseconds]')
  const raw = gunzipSync(fs.readFileSync(file)).toString('utf8')
  const rows = raw.trim().split(/\r?\n/).map(line=>JSON.parse(line))
  const {frames,events} = decode(rows)
  if (time !== undefined) {
    const frame = frames.findLast(f=>f.t<=Number(time))
    if (!frame || Number(time)>frames.at(-1).t) throw Error('Time outside replay')
    console.log(JSON.stringify(frame,null,2))
  } else {
    const out = file+'.html'
    render(rows,out)
    console.log(out,frames.length,'frames', events.length,'events')
  }
}
module.exports = {decode,patch,render}
