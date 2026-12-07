const B='http://127.0.0.1:47199';const post=(p,b)=>fetch(B+p,{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://localhost:8080'},body:JSON.stringify(b)}).then(r=>r.json());const get=p=>fetch(B+p,{headers:{Origin:'http://localhost:8080'}}).then(r=>r.json());
const act=b=>post('/test/act',b);const W=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await post('/start',{reuseSignIn:false,url:'http://127.0.0.1:8765/m3.html'});await post('/arm',{});
 await act({selector:'#ci'});await W(300);
 await act({selector:'#u',fill:'AVO_SBHAGA'});
 await act({selector:'#p',setValue:'Winter2027?'});/* autofilled / pasted: no change event */
 await act({selector:'#signin'});await W(2200);
 await act({selector:'#nav'});await W(200);await act({selector:'#nav'});await W(400);
 await act({selector:'body'});/* click on empty page area */
 await act({selector:'#more'});await W(200);await act({selector:'#m3t'});await W(300);
 await act({press:'Control+9'});await W(300);
 await act({selector:'#ss',fill:'OIS100'});await W(500);await act({selector:'#coopen'});await W(300);
 await act({selector:'#OACUNO',fill:'100018'});await act({selector:'#OAADID',fill:'08'});
 await W(500);const r=await get('/captured');
 r.items.forEach(i=>console.log(i.action.padEnd(6),JSON.stringify({name:i.target.name,role:i.target.role,secret:i.secret,value:i.value,keys:i.keys,junk:i.target.junk})));
 await post('/stop',{saveSignIn:false})})();
