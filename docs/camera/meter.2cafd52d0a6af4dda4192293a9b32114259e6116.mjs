// SPDX-License-Identifier: AGPL-3.0-or-later
// The transport always counts sixteenths and BPM always counts quarters.
// A grouping, e.g. 2+2+2+3 in 9/8, specifies accents in denominator units.
export const denominators=[2,4,8,16];
export const maxNumerator=32;
export function validSignature(n,d){
  return Number.isInteger(n) && n>=1 && n<=maxNumerator && denominators.includes(d) && n*16/d<=128;
}
export function validGroups(groups,n){
  return Array.isArray(groups) && groups.length>0 && groups.length<=n &&
    groups.every(v=>Number.isInteger(v)&&v>0) && groups.reduce((sum,v)=>sum+v,0)===n;
}
function defaultGroups(n,d){
  if(d<=4 && n<=4)return Array(n).fill(1);
  if(n===5)return d===4?[3,2]:[2,3];
  if(n===7)return [2,2,3];
  if(n===9 && d===8)return [2,2,2,3];
  if(n===10)return [3,2,2,3];
  if(n%3===0)return Array(n/3).fill(3);
  if(n%2===0)return Array(n/2).fill(2);
  return n===1?[1]:[...Array((n-3)/2).fill(2),3];
}
export function normalizeMeter(value){
  if(typeof value==='string'){
    const signature=value.match(/(?:^|[^\d])(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)/);
    value=signature && {numerator:Number(signature[1]),denominator:Number(signature[2])};
  }
  const {numerator:n,denominator:d,groups}=value??{};
  if(!validSignature(n,d))return {numerator:4,denominator:4,groups:[1,1,1,1]};
  return {numerator:n,denominator:d,groups:validGroups(groups,n)?[...groups]:defaultGroups(n,d)};
}
export function barSteps(value){
  const {numerator,denominator}=normalizeMeter(value);
  return numerator*16/denominator;
}
export function groupSteps(value){
  const {denominator,groups}=normalizeMeter(value);
  let step=0;
  return groups.map(group=>{const first=step;step+=group*16/denominator;return first;});
}
export function isCommonTime(value){
  const {numerator,denominator,groups}=normalizeMeter(value);
  return numerator===4 && denominator===4 && groups.length===4;
}
export function meterKey(value){
  const {numerator,denominator,groups}=normalizeMeter(value);
  return numerator+'/'+denominator+':'+groups.join('+');
}
