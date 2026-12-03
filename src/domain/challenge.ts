export type Challenge = { id:number; title:string; category:string; startDate:string; targetDays:30|60|90; status:'active'|'completed'; reminderEnabled:boolean; reminderTime:string };
export type DayRecord = { date:string; outcome:'success'|'failure' };
export type DayState = 'success'|'failure'|'unrecorded'|'pending'|'future';
export const localDateKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function addDays(key:string,n:number){const [y,m,d]=key.split('-').map(Number);const date=new Date(y,m-1,d+n,12);return localDateKey(date)}
export function dayNumber(start:string,key:string){const [y,m,d]=start.split('-').map(Number),[a,b,c]=key.split('-').map(Number);return Math.floor((Date.UTC(a,b-1,c)-Date.UTC(y,m-1,d))/86400000)+1}
export function dayState(ch:Challenge,key:string,records:DayRecord[],today=localDateKey()):DayState{const r=records.find(x=>x.date===key);if(r)return r.outcome;if(dayNumber(ch.startDate,key)<1||key>today)return'future';return key===today?'pending':'unrecorded'}
export function challengeStats(ch: Challenge, records: DayRecord[], today = localDateKey()) {
  const elapsed = Math.max(0, Math.min(dayNumber(ch.startDate, today), ch.targetDays));
  const goalDate = addDays(ch.startDate, ch.targetDays - 1);
  const outcomes = new Map(records.map(record => [record.date, record.outcome]));
  const lastDay = outcomes.has(today) ? today : addDays(today, -1);
  const countedThrough = lastDay < goalDate ? lastDay : goalDate;
  const denominator = Math.max(0, dayNumber(ch.startDate, countedThrough));
  let successful = 0;
  for (const [date, outcome] of outcomes) {
    if (outcome === 'success' && date >= ch.startDate && date <= countedThrough) successful++;
  }
  let streak = 0;
  for (let date = countedThrough; date >= ch.startDate && outcomes.get(date) === 'success'; date = addDays(date, -1)) {
    streak++;
  }
  const rate = denominator ? Math.round(successful / denominator * 100) : 0;
  return { elapsed, denominator, successful, rate, streak, goalDate };
}
export const canEditDate=(key:string,today=localDateKey())=>key<=today&&key>=addDays(today,-5);
