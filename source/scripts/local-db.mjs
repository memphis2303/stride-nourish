import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
export function localDB(filename,reset=false){
 const run=(sql,args=[],kind='all')=>{const p=spawnSync('/usr/bin/python3',['-c',`import sqlite3,json,sys
x=json.load(sys.stdin)
c=sqlite3.connect(x['file']); c.row_factory=sqlite3.Row
if x['kind']=='script':
 c.executescript(x['sql']); c.commit(); print('{}')
else:
 cur=c.execute(x['sql'],x['args']); rows=[dict(r) for r in cur.fetchall()]; c.commit(); print(json.dumps(rows))
`],{input:JSON.stringify({file:filename,sql,args,kind}),encoding:'utf8'});if(p.status!==0)throw Error(p.stderr);return JSON.parse(p.stdout)};
 if(reset)run('DROP TABLE IF EXISTS accounts; DROP TABLE IF EXISTS members; DROP TABLE IF EXISTS shares;','', 'script');
 run(readFileSync(new URL('../drizzle/0000_accounts_and_plans.sql',import.meta.url),'utf8'),[],'script');
 return {prepare(sql){return {bind(...args){return {async first(){return run(sql,args)[0]||null},async all(){return {results:run(sql,args)}},async run(){run(sql,args);return {success:true}}}},async first(){return run(sql)[0]||null},async all(){return {results:run(sql)}}}}};
}
