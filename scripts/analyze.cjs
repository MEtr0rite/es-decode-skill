const fs = require('node:fs')
const path = require('node:path')
const {gunzipSync} = require('node:zlib')
const {decode} = require('./replay.cjs')
const stamp = t => Math.floor(t/60000)+':'+String(Math.floor(t/1000)%60).padStart(2,'0')
const card = c => c.name + '#' + c.id + (c.tapped?'↷':'') +
  (c.types?.includes('Creature')?' '+c.power+'/'+c.toughness:'')
function view(s,seat) {
  return {
    turn:s.turnNumber,step:s.step,active:s.activePlayerId,priority:s.priorityPlayerId,
    players:s.players.map(p=>({
      id:p.id,life:p.life,library:p.librarySize,handSize:p.handSize,
      hand:String(p.id)===String(seat)?p.hand.map(card):undefined,
      mana:p.manaPool,board:p.battlefield.map(card),
      grave:p.graveyard.map(card),exile:p.exile.map(card)
    })),
    stack:s.stack.map(x=>[x.controllerId,x.sourceCard?.name,x.abilityDescription,x.targetDescription])
  }
}
function analyze(file,out) {
  const rows=gunzipSync(fs.readFileSync(file),{maxOutputLength:128*1024*1024}).toString('utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x))
  const {meta,frames}=decode(rows)
  const turns=[], decisions=[]
  let fi=-1, turn, pending=[], game=0
  function start(n,t,active){
    turn={id:'G'+game+'T'+n,t,active,seat:meta.seat,players:meta.players.map(p=>[p.seat,p.name]),timeline:[]}
    turns.push(turn)
  }
  for(const [idx,row] of rows.entries()){
    const {k,t,event:e,action:a}=row
    if(k==='chapter' && row.edge==='start'){
      game=row.game
      pending=[]
      start(0,t,null)
    }
    if(k==='key'||k==='diff'){
      const s=frames[++fi].state
      if(turn && +s.turnNumber===+turn.id.split('T')[1] && s.matchScore?.gameNumber===game){
        const v=view(s,meta.seat)
        turn.first??=v
        turn.last=v
      }
    }
    if(k==='event' && turn){
      if(e.type==='TURN_BEGAN') start(e.turnNumber,t,e.playerName)
      if(['TURN_PHASE','SPELL_REMOVED_FROM_STACK','COMBAT_ENDED','PLAYER_CONTROL'].includes(e.type))continue
      const msg=(e.message||e.type).replace(/\s+/g,' ').trim()+(e.endReason?' ('+e.endReason+')':'')
      pending.push([t,e.type,msg])
      if(/^(GAME_STARTED|GAME_OUTCOME|MULLIGAN|ADD_LOG|LAND_PLAYED|SPELL_CAST|ABILITY_ACTIVATED|PLAYER_DAMAGED|CARD_DAMAGED|DISCARD_LOG|CARD_REVEALED_TO_HAND|NOTIFY_VALUE|VALUE_CHOSEN)$/.test(e.type)
        || (e.type==='CARD_ZONE_CHANGE' && /Library -> Battlefield|Battlefield -> (Graveyard|Exile)|Hand -> Exile|Stack -> (Hand|Exile)/.test(msg))){
        turn.timeline.push([t,e.type,msg])
      }
    }
    if(k!=='action'||a.type.startsWith('SET_'))continue
    if(!turn) throw Error('Missing chapter before action at line '+(idx+1))
    const {state:s,t:frameTime}=frames[fi]
    const p=s.pendingAction||{}
    const {actionId,matchId,...choice}=a
    const id=turn.id+'L'+(idx+1)
    const options=(p.cardOptions||[]).map(c=>[c.id,c.name,c.zone])
    const prompt={...p,cardOptions:p.type==='ORDER_ABILITIES'?p.cardOptions:options}
    const aligned=a.promptVersion!=null && a.promptVersion===p.promptVersion
    const before=view(s,meta.seat)
    decisions.push({id,t,seat:meta.seat,frame:fi+1,frameTime,aligned,before,prompt,sincePrevious:pending,choice})
    pending=[]
    if(a.type==='PASS_PRIORITY' && !s.stack.length || ['AUTO_PAY','TAP_MANA'].includes(a.type))continue
    const picks=[a.cardId,...(a.targets||[]),...(a.orderedCards||[]),a.numberValue,a.stringValue,a.keepHand].filter(x=>x!=null)
    const labels=picks.map(x=>a.type==='ORDER_ABILITIES'||a.numberValue!=null?x:
      options.find(o=>o[0]===x)?.[1] ? options.find(o=>o[0]===x)[1]+'#'+x : x)
    turn.timeline.push([t,id,[a.type,...labels,p.type==='PRIORITY'?'':p.message,aligned?'':'[版本不符]'].join(' ').trim()])
  }
  if(!frames.length || !turns.length) throw Error('No usable state or chapter in replay')
  fs.mkdirSync(out,{recursive:true})
  const save=(name,str)=>fs.writeFileSync(path.join(out,name),str)
  for(const [name,list] of Object.entries({turns,decisions}))
    save(name+'.jsonl',list.map(x=>JSON.stringify(x)).join('\n')+'\n')
  const md=['# 逐回合记录','T0 为起手。时间从录像开头算起。L 后是原始行号，代表客户端请求。英文事件代表引擎记录。省略空堆叠让过、支付及部分系统事件。↷ 为横置。']
  for(const x of turns){
    md.push('## '+x.id+' · '+(x.active||'起手')+' · '+stamp(x.t))
    const first=x.first?.players.find(p=>p.hand)
    if(first)md.push('首帧手牌（可能尚未抓牌）　'+first.hand.join('、'))
    md.push(x.timeline.map(([t,k,msg])=>'- '+stamp(t)+'　'+k+'　'+msg).join('\n')||'无摘要事件')
    if(x.last)md.push('末帧　'+x.last.players.map(p=>'座位 '+p.id+'　生命 '+p.life+'　手牌 '+p.handSize+'　牌库 '+p.library).join(' / '))
  }
  save('turns.md',md.join('\n\n')+'\n')
  console.log(turns.length,'sections',decisions.length,'actions',decisions.filter(d=>!d.aligned).length,'prompt mismatches')
  return {turns,decisions,frames,rows}
}
if(require.main===module){
  const [, ,file,out]=process.argv
  if(!file||!out) throw Error('Usage: node analyze.cjs input.esreplay output-directory')
  analyze(file,out)
}
module.exports={analyze}
