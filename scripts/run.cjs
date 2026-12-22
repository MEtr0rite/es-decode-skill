const fs = require('node:fs')
const path = require('node:path')
const {analyze} = require('./analyze.cjs')
const {render} = require('./replay.cjs')
const [, ,file,root='EndstepResults'] = process.argv
if (!file || !fs.statSync(file).isFile()) throw Error('Usage: node run.cjs input.esreplay [output-parent]')
const base=path.parse(file).name.slice(0,80).replace(/[^\p{L}\p{N}._-]/gu,'_')
fs.mkdirSync(root,{recursive:true})
const out=fs.mkdtempSync(path.join(path.resolve(root),base+'-'))
console.log('Output',out)
const {turns,decisions,frames,rows}=analyze(file,out)
const meta=rows[0]
const summary={
  players:meta.players,seat:meta.seat,format:meta.formatId,complete:meta.complete,
  score:frames.at(-1).state.matchScore?.winsBySeat,
  games:turns.filter(x=>x.id.endsWith('T0')).length,
  outcomes:rows.filter(x=>x.event?.type==='GAME_OUTCOME').map(x=>[x.event.playerName,x.event.endReason]),
  turns:turns.filter(x=>!x.id.endsWith('T0')).length,frames:frames.length,
  actions:decisions.length,unmatched:decisions.filter(x=>!x.aligned).map(x=>x.id),
  missingState:turns.filter(x=>!x.first).map(x=>x.id)
}
fs.writeFileSync(path.join(out,'replay.jsonl'),rows.map(x=>JSON.stringify(x)).join('\n')+'\n')
render(rows,path.join(out,'replay.html'))
fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,2))
console.log(JSON.stringify(summary))
