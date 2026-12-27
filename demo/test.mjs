import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sandbox} from './sandbox.js'
const catalog = JSON.parse(readFileSync(new URL('tools.json',import.meta.url)))
const send = sandbox(catalog)
const call = async (name,args={}) => {
  const tool = catalog.tools.find(t=>t.name===name)
  assert.deepEqual(Object.keys(args).sort(),[...(tool.inputSchema.required||[])].sort())
  const {result} = await send({id:1,method:'tools/call',params:{name,arguments:args}})
  if (result.isError) throw Error(result.content[0].text)
  return JSON.parse(result.content[0].text)
}
assert.equal((await call('list_tickets')).length,4)
const {id} = await call('create_ticket',{title:'Test',priority:'HIGH'})
assert.equal((await call('get_ticket',{id})).status,'OPEN')
await call('advance_ticket',{id,status:'IN_PROGRESS',expectedVersion:0})
await assert.rejects(call('advance_ticket',{id,status:'RESOLVED',expectedVersion:0}),/Stale/)
await call('advance_ticket',{id,status:'RESOLVED',expectedVersion:1})
assert.deepEqual((await call('ticket_history',{id})).map(e=>e.status),['OPEN','IN_PROGRESS','RESOLVED'])
console.log('Browser adapter passed all five tools')
