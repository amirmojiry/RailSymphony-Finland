import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldPollLive,shouldPauseReplay} from '../docs/js/playback-policy.mjs';
test('live polling continues in hidden tabs only with explicitly enabled audio',()=>{
  for(const hidden of [false,true])for(const sound of [false,true]){
    assert.equal(shouldPollLive('live',hidden,sound),!hidden||sound);
    for(const mode of ['demo','replay'])assert.equal(shouldPollLive(mode,hidden,sound),false);
  }
});
test('replay continues when hidden and listening; otherwise pauses',()=>{
  for(const hidden of [false,true])for(const sound of [false,true])
    assert.equal(shouldPauseReplay(hidden,sound),hidden&&!sound);
});
