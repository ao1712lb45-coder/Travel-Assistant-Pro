'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {apply,build} = require('../src/ittms-agent');

test('ITTMS links support the default, a custom code and no agency code',()=>{
  const base='https://itinerary.ittms.com.tw/?travel_no=OSA05AK270402A';
  assert.equal(build('osa05ak270402a'),base+'&agt_no=3004C5');
  assert.equal(build('OSA05AK270402A',' 4000A1 '),base+'&agt_no=4000A1');
  assert.equal(apply(base+'&agt_no=3004C5',''),base);
  assert.equal(apply(base+'&agt_no=3004C5&x=1','OTHER'),base+'&agt_no=OTHER&x=1');
  assert.equal(apply('https://www.besttour.com.tw/itinerary/OSA05AK270402A','OTHER'),'https://www.besttour.com.tw/itinerary/OSA05AK270402A');
});
