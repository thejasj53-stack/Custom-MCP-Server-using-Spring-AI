const $ = id => document.getElementById(id)
const label = {OPEN:'Open', IN_PROGRESS:'In progress', RESOLVED:'Resolved', ALL:'All'}
const demo = document.body.dataset.mode === 'demo'
let seq = 0, records = [], selected, filter = 'ALL', last, busy = false, transport
const element = (tag, text, cls = '') => {
  const e = document.createElement(tag)
  e.textContent = text
  e.className = cls
  return e
}
function button(title, cls, action) {
  const e = element('button', title, cls)
  e.onclick = action
  return e
}
async function http(request) {
  const reply = await fetch('/mcp', {method:'POST', headers:{
    'Content-Type':'application/json', Accept:'application/json, text/event-stream'
  },body:JSON.stringify(request)})
  if (!reply.ok) throw Error('MCP returned HTTP ' + reply.status)
  if (request.id) return reply.json()
}
function inspect(side) {
  if (!last) return
  for (const tab of ['request','response']) $(tab).classList.toggle('active',tab === side)
  const code = $('json')
  code.replaceChildren()
  const text = JSON.stringify(last[side], null, 2)
  for (const part of text.split(/("(?:[^"\\]|\\.)*":?|\b(?:true|false|null|\d+)\b)/g)) {
    const cls = part.startsWith('"') ? part.endsWith(':') ? 'key' : 'string' : /\w/.test(part) ? 'number' : ''
    code.append(element('span',part,cls))
  }
  code.parentElement.scrollTop = 0
}
async function call(name,args = {},show = true) {
  const list = name === 'tools/list'
  const request = {jsonrpc:'2.0', id:++seq, method:list ? name : 'tools/call',
    params:list ? {} : {name, arguments:args}}
  const response = await transport(request)
  const result = response.result
  if (show) {
    last = {request,response}
    $('method').textContent = list ? name : 'tools/call · ' + name
    $('result').textContent = response.error || result?.isError ? '× Error' : '✓ Success'
    $('callId').textContent = 'Call #' + request.id
    inspect(name === 'ticket_history' || list || result?.isError ? 'response' : 'request')
  }
  if (response.error) throw Error(response.error.message)
  if (result.isError) throw Error(result.content[0].text)
  return list ? result.tools : JSON.parse(result.content[0].text)
}
async function perform(fn) {
  if (busy) return
  busy = true
  $('error').textContent = ''
  try { await fn() }
  catch (e) { $('error').textContent = e.message }
  finally { busy = false; render() }
}
async function refresh(show = true) {
  records = await call('list_tickets',{},show)
  selected = records.find(t=>t.id===selected?.id) || records[0]
}
async function choose(id) {
  selected = await call('get_ticket',{id})
  records = records.map(t=>t.id===id ? selected : t)
}
function render() {
  $('count').textContent = records.length
  $('filters').replaceChildren()
  for (const status of ['ALL','OPEN','IN_PROGRESS','RESOLVED']) {
    const tab = button(label[status],filter === status ? 'active' : '',()=>{
      filter = status
      render()
    })
    tab.setAttribute('aria-pressed',filter === status)
    $('filters').append(tab)
  }
  const rows = records.filter(t=>filter==='ALL' || t.status===filter)
  if (!rows.includes(selected)) selected = rows[0]
  $('tickets').replaceChildren()
  for (const t of rows) {
    const row = button('', 'row' + (t===selected?' selected':''),()=>perform(()=>choose(t.id)))
    row.setAttribute('aria-pressed', t===selected)
    const group = element('span','')
    const meta = element('span','','meta')
    meta.append(element('b','#'+t.id),element('span','·'),element('span',t.priority[0]+t.priority.slice(1).toLowerCase()+' priority',t.priority))
    group.append(element('strong',t.title),meta)
    row.append(group,element('span',label[t.status],'pill '+t.status))
    $('tickets').append(row)
  }
  const panel = $('selection')
  panel.replaceChildren()
  const t = selected
  if (!t) {
    $('tickets').append(element('p',records.length ? 'No matching tickets.' : 'Create a ticket to start the workflow.','empty'))
    return
  }
  const status = {OPEN:'IN_PROGRESS', IN_PROGRESS:'RESOLVED'}[t.status]
  const top = element('div','','selectionTop')
  top.append(element('span','Selected · #'+t.id),element('span','Version '+t.version))
  const actions = element('div','','actions')
  if (status) actions.append(button(status==='IN_PROGRESS' ? 'Start work →' : 'Resolve ticket ✓','primary',()=>perform(async()=>{
    selected = await call('advance_ticket',{id:t.id,status,expectedVersion:t.version})
    filter = 'ALL'
    await refresh(false)
    $('tickets').scrollTop = 0
  })))
  actions.append(button('History','',()=>perform(()=>call('ticket_history',{id:t.id}))))
  panel.append(top,element('h3',t.title),actions)
}
$('request').onclick = ()=>inspect('request')
$('response').onclick = ()=>inspect('response')
$('copy').onclick = async ()=>{
  try { await navigator.clipboard.writeText($('json').textContent); $('copy').textContent='Copied' }
  catch { $('copy').textContent='Select to copy' }
  setTimeout(()=>$('copy').textContent='Copy',1600)
}
$('new').onclick = ()=>$('formDialog').showModal()
$('create').onsubmit = e=>{
  e.preventDefault()
  const args = Object.fromEntries(new FormData(e.target))
  if (!args.title.trim()) return e.target.elements.title.focus()
  $('formDialog').close()
  perform(async()=>{
    selected = await call('create_ticket',args)
    e.target.reset()
    filter = 'ALL'
    await refresh(false)
    $('tickets').scrollTop = 0
  })
}
$('refresh').onclick = ()=>perform(()=>refresh())
$('guide').onclick = ()=>$('info').showModal()
for (const b of document.querySelectorAll('[data-close]')) b.onclick = ()=>b.closest('dialog').close()
$('catalog').onclick = ()=>perform(()=>call('tools/list'))
$('reset').onclick = ()=>location.reload()
$('reset').hidden = !demo
$('detail').textContent = demo ? 'Browser simulation · Sample data resets on reload.' : 'Spring AI · Local HTTP server · Up to 50 recent tickets'
$('explain').textContent = demo ? 'This browser simulation uses tool schemas exported from the Java server. Run the project locally to send requests to Spring AI.' : 'Requests go directly to your Spring AI server at /mcp.'
perform(async()=>{
  if (demo) {
    const {sandbox} = await import('./sandbox.js')
    transport = sandbox(await (await fetch('./tools.json')).json())
    $('mode').textContent = 'Browser demo'
  } else {
    transport = http
    await http({jsonrpc:'2.0',id:++seq,method:'initialize',params:{protocolVersion:'2025-11-25',
      clientInfo:{name:'desk-playground',version:'1.0'},capabilities:{}}})
    await http({jsonrpc:'2.0',method:'notifications/initialized',params:{}})
    $('mode').textContent = 'Spring AI connected'
  }
  $('toolCount').textContent = (await call('tools/list',{},false)).length
  await refresh(!demo)
  if (demo) await choose(records[0].id)
})
