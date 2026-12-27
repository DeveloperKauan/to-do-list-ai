import test from 'node:test';
import assert from 'node:assert/strict';
import {executarCenariosAccessFixture} from './cenarios-access-fixture.mjs';
test('JOSE JWT Access: claims, assinatura, chaves, sujeito e fronteira (somente fixture)',async()=>{
 const r=await executarCenariosAccessFixture();
 assert.deepEqual(r,{estado:'fixture_local',controles:56});
});
