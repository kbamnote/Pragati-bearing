'use strict';
(() => {
  const menu=document.querySelector('.nav-menu');
  document.addEventListener('click',event=>{if(!menu.contains(event.target))menu.open=false;});
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && menu.open){menu.open=false;menu.querySelector('summary').focus();}
  });

  const families={
    ball:['Deep groove ball bearings','PB–D01'],
    tapered:['Tapered roller bearings','PB–T01'],
    cylindrical:['Cylindrical roller bearings','PB–C01']
  };
  const unitPrices={ball:450,tapered:1250,cylindrical:1650};
  const money=value=>'₹'+value.toLocaleString('en-IN');
  const key='pragati.enquiry.v1';
  let list={};
  function readList(){
    try{
      const saved=JSON.parse(localStorage.getItem(key)||'{}');
      list=Object.fromEntries(Object.entries(saved).filter(([id,qty])=>Object.hasOwn(families,id)&&Number.isInteger(qty)&&qty>0&&qty<=9999));
    }catch{list={};}
  }
  function updateCounts(){
    const count=Object.values(list).reduce((sum,qty)=>sum+qty,0);
    document.querySelectorAll('[data-count]').forEach(node=>node.textContent=count);
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify(list));}catch{}
    updateCounts();
  }
  function renderList(){
    updateCounts();
    const host=document.querySelector('#basket-lines');
    if(!host)return;
    host.replaceChildren();
    document.querySelector('#checkout').hidden=!Object.keys(list).length;
    if(!Object.keys(list).length){
      const p=document.createElement('p');p.textContent='Choose products from the catalogue or describe a part in the form.';host.append(p);return;
    }
    for(const [id,qty] of Object.entries(list)){
      const row=document.createElement('div');row.className='basket-line';
      const label=document.createElement('div'),name=document.createElement('strong'),ref=document.createElement('small');
      name.textContent=families[id][0];ref.textContent=families[id][1]+' · '+money(unitPrices[id])+' each (demo)';
      const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';
      remove.setAttribute('aria-label','Remove '+families[id][0]);
      remove.onclick=()=>{delete list[id];save();renderList();};
      label.append(name,ref,remove);
      const input=document.createElement('input');input.type='number';input.min='1';input.max='9999';input.step='1';input.value=qty;
      input.setAttribute('aria-label','Quantity for '+families[id][0]);
      input.onchange=()=>{if(!input.value || !input.checkValidity()){input.reportValidity();input.value=list[id];return;}list[id]=input.valueAsNumber;save();renderList();};
      row.append(label,input);host.append(row);
    }
    const total=document.createElement('p');total.className='basket-total';total.textContent='Demo subtotal · '+money(Object.entries(list).reduce((sum,[id,qty])=>sum+qty*unitPrices[id],0));host.append(total);
  }
  readList();renderList();
  window.addEventListener('storage',event=>{if(event.key===key || event.key===null){readList();renderList();}});
  window.addEventListener('pageshow',event=>{if(event.persisted){readList();renderList();}});
  document.querySelectorAll('[data-add]').forEach(button=>button.onclick=()=>{
    const id=button.dataset.add,input=document.querySelector('#qty-'+id);
    if(!input.reportValidity())return;
    readList();
    const next=(list[id]||0)+input.valueAsNumber;
    const status=document.querySelector('#cart-message');
    if(next>9999){status.textContent='Maximum quantity per family is 9,999.';return;}
    list[id]=next;save();status.textContent=input.value+' added · '+families[id][0];
  });

  document.querySelectorAll('.solution-card').forEach(card=>{
    const img=card.querySelector('img'),target=card.querySelector('.target'),buttons=card.querySelectorAll('[data-note]');
    buttons.forEach(button=>button.onclick=()=>{
      const active=button.getAttribute('aria-pressed')!=='true';
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(active && b===button)));
      const x=button.dataset.x+'%',y=button.dataset.y+'%';
      img.style.transformOrigin=x+' '+y;img.style.transform=active?'scale(1.24)':'';
      target.style.left=x;target.style.top=y;target.style.opacity=active?'1':'0';
      card.querySelector('.point-note').textContent=active?button.dataset.note:'Select a detail to inspect the cutaway.';
    });
  });
  const docs=document.querySelectorAll('.sample-doc'),docButtons=document.querySelectorAll('[data-doc]');
  docButtons.forEach((button,index)=>button.onclick=()=>{
    docButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    docs.forEach((doc,i)=>doc.hidden=i!==index);
  });

  const form=document.querySelector('#request-form');
  if(!form)return;
  const topic=new URLSearchParams(location.search).get('topic');
  if(topic)form.elements.subject.value=topic.slice(0,130);
  const dialog=document.querySelector('#request-preview'),text=dialog.querySelector('pre'),status=document.querySelector('#request-status');
  const send=document.querySelector('#send-wa');
  const place=document.querySelector('#place-order');
  let live=false,payload=null;
  place.onclick=()=>{
    place.hidden=true;dialog.querySelector('h2').textContent='Demo order complete';
    status.textContent='Simulation complete. No payment was taken or order sent.';
  };
  if(location.protocol!=='file:')fetch('api/whatsapp-status').then(r=>r.json()).then(info=>{
    live=info.enabled===true;
    if(live)document.querySelector('#route-status').textContent='WhatsApp delivery is available after preview. Email uses a demo destination.';
  }).catch(()=>{});
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const checkout=e.submitter?.value==='checkout';
    const data=new FormData(form), channel=data.get('channel');
    dialog.querySelector('h2').textContent=checkout?'Review demo order':'Enquiry preview';
    place.hidden=!checkout;
    const lines=['Subject: '+data.get('subject'),'Name: '+data.get('name'),'Reply email: '+data.get('email')];
    if(data.get('company').trim())lines.push('Company: '+data.get('company').trim());
    for(const [id,qty] of Object.entries(list))lines.push(families[id].join(' · ')+' × '+qty);
    if(data.get('quantity'))lines.push('Requested quantity: '+data.get('quantity'));
    if(data.get('notes').trim())lines.push('Details: '+data.get('notes').trim());
    if(checkout)lines.push('Demo order total: '+money(Object.entries(list).reduce((sum,[id,qty])=>sum+qty*unitPrices[id],0)));
    payload=lines.join('\n');
    text.textContent=(!checkout && channel==='Email'?'To: sales@pragatibearing.example\n\n':'')+payload;
    document.querySelector('#draft-channel').textContent=checkout?'Demo checkout':channel+(channel==='WhatsApp'&&live?' enquiry':' · demo preview');
    send.hidden=checkout||channel!=='WhatsApp'||!live;send.disabled=false;
    status.textContent=checkout?'Sample prices. Placing a demo order simulates checkout.':send.hidden?'Demo preview. You can copy this draft.':'Review the details before sending.';
    dialog.showModal();
  });
  document.querySelector('#copy-draft').onclick=async()=>{
    try{await navigator.clipboard.writeText(text.textContent);status.textContent='Enquiry copied.';}
    catch{const range=document.createRange();range.selectNodeContents(text);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);status.textContent='Draft selected. Use your device’s copy command.';}
  };
  send.onclick=async()=>{
    send.disabled=true;status.textContent='Submitting enquiry…';
    try{
      const response=await fetch('api/whatsapp-enquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:payload})});
      if(!response.ok)throw Error();
      status.textContent='Enquiry accepted by WhatsApp.';send.hidden=true;
    }catch{status.textContent='Delivery could not be confirmed. You can copy your enquiry.';}
  };
  document.querySelector('#close-draft').onclick=()=>dialog.close();
})();
