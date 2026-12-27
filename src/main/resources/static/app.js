const $ = id => document.getElementById(id)
const demo = document.body.dataset.mode === 'demo'
const labels = { OPEN:'Open', IN_PROGRESS:'In progress', RESOLVED:'Resolved' }
const steps = { OPEN:'Reported', IN_PROGRESS:'Work started', RESOLVED:'Resolved' }
const time = new Intl.DateTimeFormat('en-GB', {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
let records = [], selected, events = [], busy = false, transport, seq = 0
let side = 'request'
const calls = []

function el(tag, text, className = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}

async function http(request) {
  const reply = await fetch('/mcp', {
    method:'POST', body:JSON.stringify(request),
    headers:{'Content-Type':'application/json', Accept:'application/json, text/event-stream'}
  })
  if (!reply.ok) throw Error('MCP returned HTTP ' + reply.status)
  if (request.id) return reply.json()
}

function inspect(tab) {
  side = tab
  const call = calls[$('calls').selectedIndex]
  $('json').textContent = call ? JSON.stringify(call[side], null, 2) : ''
  for (const key of ['request','response']) $(key).setAttribute('aria-pressed', key === side)
}

async function call(name, args = {}) {
  const catalog = name === 'tools/list'
  const request = {jsonrpc:'2.0', id:++seq, method:catalog ? name : 'tools/call',
    params:catalog ? {} : {name, arguments:args}}
  const response = await transport(request)
  calls.unshift({request,response})
  $('calls').prepend(el('option', '#' + request.id + '  ' + name))
  if (calls.length > 30) {
    calls.pop()
    $('calls').lastElementChild.remove()
  }
  $('calls').selectedIndex = 0
  inspect(catalog ? 'response' : 'request')
  if (response.error) throw Error(response.error.message)
  if (response.result.isError) throw Error(response.result.content[0].text)
  return catalog ? response.result.tools : JSON.parse(response.result.content[0].text)
}

async function perform(fn) {
  if (busy) return
  busy = true
  $('error').textContent = ''
  $('new').disabled = true
  try {
    await fn()
  } catch (e) {
    $('error').textContent = e.message + ' Refresh the register to check the latest status.'
  } finally {
    busy = false
    $('new').disabled = false
    render()
  }
}

async function select(id) {
  events = []
  selected = id ? await call('get_ticket', {id}) : null
  if (selected) {
    records = records.map(t => t.id === id ? selected : t)
    events = await call('ticket_history', {id})
  }
}

async function refresh(id = selected?.id) {
  records = await call('list_tickets')
  await select(records.find(t => t.id === id)?.id ?? records[0]?.id)
}

async function save(name, args) {
  const ticket = await call(name, args)
  $('filter').value = 'ALL'
  $('search').value = ''
  await refresh(ticket.id)
  $('tickets').scrollTop = 0
}

function render() {
  const query = $('search').value.trim().toLowerCase()
  const status = $('filter').value
  const rows = records.filter(t => (status === 'ALL' || status === t.status) &&
    [t.title, t.location, t.resolution, '#' + t.id].join(' ').toLowerCase().includes(query))
  $('tickets').replaceChildren()
  $('count').textContent = rows.length + ' of ' + records.length + ' issues'
  if (!rows.length) {
    $('tickets').append(el('p', records.length ? 'No matches. Try another room or status.' :
      'No issues yet. Use “Report issue” to add one.', 'empty'))
  }
  for (const t of rows) {
    const row = el('button', '', 'row')
    row.setAttribute('aria-pressed', t.id === selected?.id)
    const issue = el('span', '')
    issue.append(el('strong',t.title),el('small',t.location || 'No room listed'))
    const priority = t.priority[0] + t.priority.slice(1).toLowerCase()
    row.append(el('span','#' + t.id,'id'), issue, el('span',priority,t.priority),
      el('span',labels[t.status],'status ' + t.status))
    row.onclick = () => perform(async () => {
      await select(t.id)
      if (matchMedia('(max-width: 850px)').matches) $('selection').scrollIntoView({block:'start'})
    })
    $('tickets').append(row)
  }
  renderDetails(rows.find(t => t.id === selected?.id))
}

function renderDetails(t) {
  const panel = $('selection')
  panel.replaceChildren()
  if (!t) {
    panel.append(el('p','Select an issue to see its history.','empty'))
    return
  }
  panel.append(el('div','Issue #' + t.id,'id'), el('h2',t.title),
    el('p',t.location || 'No room listed','location'), el('h3','Activity'))
  const log = el('ol','')
  for (const e of events) {
    const item = el('li','')
    item.append(el('span',steps[e.status]),el('time',time.format(new Date(e.changedAt))))
    log.append(item)
  }
  panel.append(log)
  if (t.resolution) panel.append(el('h3','Fix'),el('p',t.resolution,'note'))
  if (t.status === 'RESOLVED') return
  const start = t.status === 'OPEN'
  const action = el('button',start ? 'Start work' : 'Resolve issue','primary')
  action.onclick = () => {
    if (start) {
      perform(() => save('advance_ticket',{id:t.id,status:'IN_PROGRESS',expectedVersion:t.version}))
    } else {
      $('resolving').textContent = '#' + t.id + ' · ' + t.title
      $('closeDialog').showModal()
    }
  }
  panel.append(action)
}

$('new').onclick = () => $('formDialog').showModal()
$('create').onsubmit = e => {
  e.preventDefault()
  const form = e.target
  const args = Object.fromEntries(new FormData(form))
  $('formDialog').close()
  perform(async () => {
    await save('create_ticket',args)
    form.reset()
  })
}
$('resolve').onsubmit = e => {
  e.preventDefault()
  const form = e.target
  const resolution = form.elements.resolution.value.trim()
  if (!resolution) return form.elements.resolution.focus()
  $('closeDialog').close()
  perform(async () => {
    await save('advance_ticket',{id:selected.id,status:'RESOLVED',expectedVersion:selected.version,resolution})
    form.reset()
  })
}
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close()
$('closeDialog').onclose = () => $('resolve').reset()
$('refresh').onclick = () => perform(() => refresh())
$('filter').onchange = render
$('search').oninput = render
$('calls').onchange = () => inspect(side)
$('catalog').onclick = () => perform(() => call('tools/list'))
$('request').onclick = () => inspect('request')
$('response').onclick = () => inspect('response')
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('json').textContent)
    $('copy').textContent = 'Copied'
  } catch {
    $('copy').textContent = 'Select to copy'
  }
  setTimeout(() => $('copy').textContent = 'Copy',1600)
}
$('reset').onclick = () => location.reload()
$('reset').hidden = !demo
$('detail').textContent = demo ? 'Browser demo · Sample issues reset on reload.' :
  'Spring AI · Local database · Showing up to 50 recent issues'

perform(async () => {
  if (demo) {
    const {sandbox} = await import('./sandbox.js')
    transport = sandbox(await (await fetch('./tools.json')).json())
  } else {
    transport = http
    await http({jsonrpc:'2.0',id:++seq,method:'initialize',params:{protocolVersion:'2025-11-25',
      clientInfo:{name:'lab-desk',version:'1.0'},capabilities:{}}})
    await http({jsonrpc:'2.0',method:'notifications/initialized',params:{}})
  }
  await call('tools/list')
  await refresh()
})
