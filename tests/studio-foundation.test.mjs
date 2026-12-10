import {test} from "node:test";
import assert from "node:assert/strict";
import {safeReturnPath} from "../src/lib/studio-navigation.ts";
import {defaultPreferences,preferencesSchema} from "../src/lib/studio-preferences.ts";
import {boundedCheck} from "../src/lib/studio-status.ts";
test("protected return path accepts only released local routes",()=>{for(const p of ["/books/abc?tab=preview","/help?tab=rules","/settings","/dashboard","/generators","/generators/word-search","/generators/maze","/generators/word-scramble","/generators/crossword","/generators/secret-code","/library","/production","/production/recipes/new"])assert.equal(safeReturnPath(p),p);assert.equal(safeReturnPath("http://127.0.0.1:3000/books/a","http://127.0.0.1:3000"),"/books/a");});
test("external and unreleased redirects rejected",()=>{for(const p of ["https://evil.test/books","//evil.test/books","/\\evil.test/books","/unreleased","/generators/unreleased","/books/../login","/api/auth/signout",null])assert.equal(safeReturnPath(p),"/dashboard");});
test("workspace preference validation and safe defaults",()=>{assert.deepEqual(preferencesSchema.parse(defaultPreferences),defaultPreferences);assert.equal(preferencesSchema.safeParse({...defaultPreferences,pageSize:"6x9"}).success,false);assert.equal(preferencesSchema.safeParse({...defaultPreferences,zoom:"999%"}).success,false);});
test("health check timeout and rejection stay bounded",async()=>{assert.equal(await boundedCheck(()=>Promise.resolve("available"),"unavailable",10),"available");assert.equal(await boundedCheck(()=>Promise.reject(new Error("SECRET")),"unavailable",10),"unavailable");assert.equal(await boundedCheck(()=>new Promise(()=>{}),"unavailable",10),"unavailable");});
