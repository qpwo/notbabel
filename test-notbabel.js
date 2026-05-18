#!/usr/bin/env node
"use strict";

const assert = require("node:assert");
const notbabel = require("./notbabel.js");

function compact(s) {
    return s.replace(/\s+/g, " ").trim();
}

function okSyntax(ts) {
    const js = notbabel.strip(ts);
    new Function(js);
    return js;
}

let js = okSyntax(`
interface User { name: string; }
type Name = string | number;
function greet<T>(user: User, loud?: boolean): string {
  const msg: string = "hello " + user.name;
  return msg as string;
}
`);
assert(!/\binterface\b/.test(js));
assert(!/\btype Name\b/.test(js));
assert(!/: string/.test(js));
assert(!/\bas string\b/.test(js));

js = okSyntax(`
const o = {a: b, c: 1};
const f = <T>(x: T): T => x as T;
const y = foo<string>(f(1));
`);
assert(compact(js).includes("const o = {a: b, c: 1};"));
assert(!compact(js).includes("<T>"));
assert(!compact(js).includes(": T"));

js = okSyntax(`
abstract class A<T> implements I, J {
  private readonly x!: number;
  public method<U>(y?: U): U {
    return y as U;
  }
}
`);
assert(!/\bimplements\b/.test(js));
assert(!/\bprivate\b/.test(js));
assert(!/\breadonly\b/.test(js));
assert(!/\bpublic\b/.test(js));

js = notbabel.strip(`import {x as y} from "m"; export {y as z}; const a = y as number;`);
assert(compact(js).includes('import {x as y} from "m";'));
assert(compact(js).includes("export {y as z};"));
assert(!compact(js).includes("as number"));

console.log("ok");
