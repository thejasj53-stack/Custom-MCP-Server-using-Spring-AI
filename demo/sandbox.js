// Browser-only adapter for the public playground. Never shipped inside the Java server.
export function sandbox(catalog) {
  const titles = ['Exported report is missing rows', 'Update billing address',
    'VPN disconnects after login', 'Password reset email delayed']
  const tickets = titles.map((title, i) => ({
    id: 1042 - i, title, priority: ['HIGH','LOW','MEDIUM','MEDIUM'][i],
    status: ['OPEN','OPEN','IN_PROGRESS','RESOLVED'][i], version: [0,0,1,2][i],
    updatedAt: new Date(Date.now() - (i + 1) * 3600000).toISOString()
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
      const ticket = {id: Math.max(...tickets.map(t=>t.id)) + 1, title, priority: args.priority,
        status:'OPEN', version:0, updatedAt:new Date().toISOString()}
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
