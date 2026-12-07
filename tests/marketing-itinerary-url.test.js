'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { marketingItineraryUrl } = require('../src/copy-generator');

test('step four keeps the selected departure and uses the ITTMS agency URL', () => {
  const expected = 'https://itinerary.ittms.com.tw/?travel_no=OSA05AK270402A&agt_no=3004C5';
  assert.equal(marketingItineraryUrl('https://www.besttour.com.tw/itinerary/OSA05AK270402A','OSA05AK270403A'),expected);
  assert.equal(marketingItineraryUrl('https://itinerary.ittms.com.tw/?travel_no=OSA05AK270402A&agt_no=old'),expected);
  assert.equal(marketingItineraryUrl('', 'osa05ak270402a'),expected);
  assert.equal(marketingItineraryUrl('https://example.com/itinerary/OSA05AK270402A',''), '');
});
