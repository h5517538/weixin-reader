function split(s,b){
 let re=/^(?:§ .+|第[０-９0-9一二三四五六七八九十百千零〇○两兩廿]+[章回卷节節篇部].{0,65}|卷[一二三四五六七八九十百]+|〈.{1,30}〉|楔子.{0,35}|(?:chapter|book)\s+[\divxlc]+\b.{0,60})$/i
 if(b.id==='24032')s=s.replace(/^(第.{1,5}回.{8,24}?)([话話]说|話說)/gm,'$1\n$2')
 let arr=[],part={name:'序言',body:[]}
 for(let raw of s.replace(/\r/g,'').split('\n')){
  let line=raw.trim()
  if(!line||/^-{6,}$/.test(line))continue
  if((re.test(line)&&!(b.id==='24264'&&/^第.+?回[中了]/.test(line))&&!(b.id==='27166'&&line.startsWith('第')))||(b.id==='27166'&&/^([头頭][发發]的故事|狂人日[记記]|孔乙己|[药藥]|明天|一件小事|[风風]波|故[乡鄉]|阿[QＱ]正[传傳]|端午[节節]|白光|兔和[猫貓]|[鸭鴨]的喜[剧劇]|社[戏戲])$/.test(line))){
   if(part.body.length)arr.push(part)
   part={name:line.replace(/^§ /,''),body:[]}
  }else part.body.push(line)
 }
 if(part.body.length||!arr.length)arr.push(part)
 if(arr.length===1&&arr[0].name==='序言'){let body=arr[0].body.join('\n');arr=[];for(let i=0;i<body.length||i===0;i+=9000)arr.push({name:i?'第 '+(arr.length+1)+' 节':b.title,body:body.slice(i,i+9000).split('\n')})}
 return arr
}
const db=new Promise((ok,fail)=>{let r=indexedDB.open('songjian',1);r.onupgradeneeded=()=>r.result.createObjectStore('books');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)})
async function fileDB(op,id,s){let store=(await db).transaction('books','readwrite').objectStore('books');return new Promise((ok,fail)=>{let r=op==='put'?store.put(s,id):store[op](id);r.transaction.oncomplete=()=>ok(r.result);r.transaction.onabort=()=>fail(r.error)})}
