import { describe, expect, it } from 'vitest';
import { calculateLandedCost, getVerdict } from './rules';
import type { Deal, ProductHistory } from './types';
const deal:Deal={product:'Sample',retailer:'Shop',claimedWas:100,now:70,shipsFrom:'Ireland',quantity:1,reductionDate:'2026-11-27'};
const item:ProductHistory={retailer:'Shop',product:'Sample',aliases:[],shipsFrom:'Ireland',history:[{date:'2026-10-28',price:100},{date:'2026-11-09',price:89},{date:'2026-11-27',price:70}]};
describe('30-day rules and import estimate',()=>{
 it('marks a claim genuine when it is at or below the prior low',()=>expect(getVerdict({...deal,claimedWas:89},item).status).toBe('genuine'));
 it('marks an inflated WAS likely misleading and computes real discount',()=>{const v=getVerdict(deal,item);expect(v.status).toBe('misleading');expect(v.priorPrice).toBe(89);expect(v.realDiscount).toBeCloseTo(19/89)});
 it('returns unverified without history',()=>expect(getVerdict(deal,null).status).toBe('unverified'));
 it('adds duty and handling for two UK items under €150',()=>expect(calculateLandedCost({...deal,shipsFrom:'United Kingdom',quantity:2})).toMatchObject({importCharges:10,landedCost:150}));
 it('adds no import charges for an EU shipment',()=>expect(calculateLandedCost({...deal,shipsFrom:'France'}).importCharges).toBe(0));
});
