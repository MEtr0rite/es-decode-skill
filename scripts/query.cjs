const fs=require('node:fs')
const [file,id,mode]=process.argv.slice(2)
if(!file||!id) throw Error('Usage: node query.cjs decisions.jsonl G1T12L819 [--reveal]')
const data=fs.readFileSync(file,'utf8').trim().split(/\r?\n/).map(JSON.parse)
const index=data.findIndex(d=>d.id===id)
if(index<0) throw Error('Unknown decision '+id)
const {choice,...context}=data[index]
const result= mode==='--reveal'?{...context,choice}:context
console.log(JSON.stringify(result,null,2))
