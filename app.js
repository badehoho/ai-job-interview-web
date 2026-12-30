"use strict";
const $ = id => document.getElementById(id);
const labels = ['Question 1','Answer 1','Question 2','Answer 2','Feedback'];
let mode, busy = false, session = null;

async function request(path, data) {
  const res = await fetch(path, data ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)} : {});
  const result = await res.json();
  if (!res.ok) throw new Error(result.error);
  return result;
}
function controls() {
  $('send').disabled = busy || !$('answer').value.trim();
  $('answer').readOnly = busy;
  $('start').disabled = busy || !mode?.ready;
  $('reset').disabled = busy;
}
function line(parent, title, text) {
  const heading = document.createElement('h3'), p = document.createElement('p');
  heading.textContent = title;
  p.textContent = text;
  parent.append(heading,p);
}
function display() {
  const messages = session.messages, step = (messages.length - 1) / 2;
  $('welcome').hidden = true;
  $('stage').hidden = step === 2;
  $('result').hidden = step !== 2;
  $('answer').value = '';
  $('history').hidden = $('save').hidden = $('reset').hidden = false;
  $('save').textContent = step === 2 ? 'Download transcript' : 'Save partial transcript';
  $('messages').replaceChildren();
  messages.forEach((v,i)=>line($('messages'),labels[i],v));
  document.querySelectorAll('li').forEach((el,i)=>{
    el.classList.toggle('past',i<step);
    if (i===step) el.setAttribute('aria-current','step'); else el.removeAttribute('aria-current');
  });
  if (step < 2) {
    $('step').textContent = `Question ${step+1} of 2`;
    $('question').textContent = messages.at(-1);
  } else {
    $('finish').textContent = mode.test ? 'Test complete · No assessment' : 'Your feedback';
    $('review').textContent = messages.at(-1);
  }
}
async function advance() {
  if (busy || !mode?.ready || (session && (!$('answer').value.trim() || session.messages.length >= 5))) return;
  busy = true; controls();
  $('status').textContent = 'Preparing the next step…'; $('error').textContent = '';
  try {
    session = session ? await request('/answer',{id:session.id, turn:(session.messages.length+1)/2,answer:$('answer').value}) : await request('/start',{});
    display();
  } catch (e) {
    $('error').textContent = e.message + ' Your draft has not been cleared.';
  } finally {
    busy=false; controls(); $('status').textContent='';
    if (session) $(session.messages.length===5?'finish':'answer').focus();
  }
}
$('start').onclick=advance;
$('form').onsubmit=e=>{e.preventDefault();advance();};
$('answer').oninput=controls;
$('answer').onkeydown=e=>{
  if (!e.isComposing && e.key==='Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault(); if (!e.repeat) advance();
  }
};
$('reset').onclick=()=>{if (!busy && confirm('Start over? Save your transcript first.')) location.reload();};
$('save').onclick=()=>{
  const completed=session.messages.length===5;
  const header = ['AI Job Interview · Business analyst',mode.test?'OFFLINE TEST ONLY — NOT PRACTICE':'API interview',completed?'Complete':'Incomplete',new Date().toISOString()].join('\n');
  const text = session.messages.map((msg,i)=>`${labels[i]}\n${msg}`).join('\n\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([header+'\n\n'+text+'\n'],{type:'text/plain;charset=utf-8'}));
  a.download=`${mode.test?'TEST-ONLY':'interview'}-${completed?'full':'partial'}-${Date.now()}.txt`;
  a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
request('/mode').then(data=>{
  mode=data;
  $('mode').textContent=data.test?'OFFLINE TEST ONLY':'LIVE API MODE';
  $('scope').textContent=data.test?'Fixed test prompts. No model, no assessment. Use placeholder text only.':`Your answers go to ${data.provider}. Leave out personal and confidential details. Feedback may contain mistakes.`;
  if (data.test) $('start').textContent='Start test';
  if (!data.ready) $('error').textContent=`${data.configError} No interview has started.`;
  controls();
}).catch(()=>{$('error').textContent='Cannot reach the interview server. Use the launcher and open the address it shows.';});
