// Browser-only adapter for the public playground. Never shipped inside the Java server.
export function sandbox(catalog) {
  const samples = [
    ['Monitor goes blank after login', 'Lab 2 / PC 14', 'HIGH', 0, 9],
    ['MySQL service won’t start', 'DBMS lab / PC 06', 'HIGH', 1, 26],
    ['Spacebar sticks', 'Lab 1 / PC 03', 'LOW', 0, 58],
    ['Projector only shows a blue screen', 'Seminar hall', 'MEDIUM', 1, 114],
    ['Can’t print lab records', 'Print room', 'MEDIUM', 2, 1470, 'Cleared a stuck job and restarted the print queue.'],
    ['No network on the last row', 'Lab 3', 'HIGH', 2, 1640, 'Replaced the cable between the two switches.']
  ]
  const tickets = samples.map(([title,location,priority,version,age,resolution],i) => ({
    id: 38 - i, title, location, priority, version, resolution:resolution || null,
    status: ['OPEN','IN_PROGRESS','RESOLVED'][version],
    updatedAt: new Date(Date.now() - age*60000).toISOString()
  }))
  const history = new Map()
  const event = t => ({version:t.version,status:t.status,changedAt:t.updatedAt})
  for (const t of tickets) {
    history.set(t.id, ['OPEN','IN_PROGRESS','RESOLVED'].slice(0, t.version + 1)
      .map((status, version) => ({version, status,
        changedAt: new Date(Date.parse(t.updatedAt) - (t.version - version)*600000).toISOString()})))
  }

  function run(name, args) {
    if (name === 'list_tickets') return tickets.slice(0, 50)
    if (name === 'create_ticket') {
      const title = args.title?.trim()
      if (!title || title.length > 120) throw Error('Provide a title of 1 to 120 characters.')
      if (!['HIGH','MEDIUM','LOW'].includes(args.priority)) throw Error('Invalid priority.')
      const location = args.location?.trim() || null
      if (location && location.length > 60) throw Error('Location is too long.')
      const ticket = {id: Math.max(...tickets.map(t=>t.id)) + 1, title, priority: args.priority,
        location, resolution:null, status:'OPEN', version:0, updatedAt:new Date().toISOString()}
      tickets.unshift(ticket)
      history.set(ticket.id,[event(ticket)])
      return ticket
    }
    const t = tickets.find(t=>t.id===args.id)
    if (!t) throw Error('Ticket not found.')
    if (name === 'get_ticket') return t
    if (name === 'ticket_history') return history.get(t.id)
    if (name !== 'advance_ticket') throw Error('Unknown tool.')
    if (t.version !== args.expectedVersion) throw Error('Stale version. Fetch the ticket again.')
    if (!args.status || args.status !== ({OPEN:'IN_PROGRESS',IN_PROGRESS:'RESOLVED'})[t.status])
      throw Error('Follow OPEN → IN_PROGRESS → RESOLVED.')
    const fix = args.resolution?.trim() || null
    if (fix && (args.status !== 'RESOLVED' || fix.length > 300)) throw Error('Invalid resolution.')
    t.resolution = fix
    t.status = args.status
    t.updatedAt = new Date().toISOString()
    t.version++
    history.get(t.id).push(event(t))
    tickets.splice(tickets.indexOf(t),1)
    tickets.unshift(t)
    return t
  }
  return async ({id,method,params}) => {
    let result
    if (method === 'tools/list') result = catalog
    else {
      try {
        result = {content:[{type:'text',text:JSON.stringify(run(params.name, params.arguments))}],isError:false}
      } catch (e) {
        result = {content:[{type:'text',text:e.message}],isError:true}
      }
    }
    return {jsonrpc:'2.0',id,result}
  }
}
