import {test} from "node:test";
import assert from "node:assert/strict";
import {readBoundedBody,readBoundedJson,BodyLimitError} from "../src/lib/bounded-body.ts";
const req=body=>new Request("http://127.0.0.1",{method:"POST",body,duplex:"half"});
test("valid bounded JSON",async()=>assert.deepEqual(await readBoundedJson(req('{"ok":true}')),{ok:true}));
test("malformed JSON handled",async()=>assert.equal(await readBoundedJson(req("{")),null));
test("exact byte limit accepted",async()=>assert.equal((await readBoundedBody(req("abcd"),4)).length,4));
test("chunked body cannot bypass limit",async()=>{const stream=new ReadableStream({start(c){c.enqueue(new Uint8Array(4));c.enqueue(new Uint8Array(5));c.close();}});await assert.rejects(readBoundedBody(req(stream),8),BodyLimitError);});
test("oversized declared length rejected",async()=>await assert.rejects(readBoundedBody(new Request("http://127.0.0.1",{method:"POST",headers:{"content-length":"99"},body:"x"}),8),BodyLimitError));
