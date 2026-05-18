(function notbabelFactory(global) {
"use strict";

var rxTypes = [
    "text/typescript",
    "application/typescript",
    "text/ts",
    "application/ts",
    "text/notbabel"
];

function strip(source) {
    var s = String(source);
    var out = s.split("");
    var st = [];
    var varDecl = null;
    var pendingClass = false;
    var i = 0;

    while (i < s.length) {
        endOldVarDecl();

        var c = s[i];

        if (isWs(c)) {
            i++;
            continue;
        }

        if (starts(s, i, "//")) {
            i = lineCommentEnd(s, i);
            continue;
        }

        if (starts(s, i, "/*")) {
            i = blockCommentEnd(s, i);
            continue;
        }

        if (c === '"' || c === "'") {
            i = stringEnd(s, i);
            continue;
        }

        if (c === "`") {
            i = templateEnd(s, i);
            continue;
        }

        if (c === "/" && regexPossible(s, i)) {
            i = regexEnd(s, i);
            continue;
        }

        if (isIdStart(c)) {
            var j = idEnd(s, i);
            var w = s.slice(i, j);

            if (w === "class") {
                pendingClass = true;
            }

            if (w === "var" || w === "let" || w === "const") {
                varDecl = markDepth(false);
            }

            if (w === "export") {
                var e = exportDropEnd(s, i);
                if (e > i) {
                    blank(out, i, e);
                    i = e;
                    continue;
                }
            }

            if (w === "import") {
                var im = importDropEnd(s, i);
                if (im > i) {
                    blank(out, i, im);
                    i = im;
                    continue;
                }
            }

            if (w === "declare") {
                var de = statementEnd(s, i);
                blank(out, i, de);
                i = de;
                continue;
            }

            if (w === "interface") {
                var ie = declarationEnd(s, i);
                blank(out, i, ie);
                i = ie;
                continue;
            }

            if (w === "type" && isTypeAliasAt(s, i)) {
                var te = statementEnd(s, i);
                blank(out, i, te);
                i = te;
                continue;
            }

            if (w === "implements") {
                var imp = implementsEnd(s, j);
                blank(out, i, imp);
                i = imp;
                continue;
            }

            if (isEraseWord(w) && prevSig(s, i) !== ".") {
                blank(out, i, j);
                i = j;
                continue;
            }

            if ((w === "as" || w === "satisfies") && shouldStripAs(s, i)) {
                var ae = typeEnd(s, j, "as");
                blank(out, i, ae);
                i = ae;
                continue;
            }

            i = j;
            continue;
        }

        if (c === "(") {
            st.push({
                c: c,
                kind: parenKind(s, i)
            });
            i++;
            continue;
        }

        if (c === "{") {
            st.push({
                c: c,
                kind: braceKind(s, i, pendingClass)
            });
            pendingClass = false;
            i++;
            continue;
        }

        if (c === "[") {
            st.push({
                c: c,
                kind: "bracket"
            });
            i++;
            continue;
        }

        if (c === ")" || c === "}" || c === "]") {
            st.pop();
            i++;
            continue;
        }

        if (c === ":" && shouldStripColon(s, i, st, varDecl)) {
            var ce = typeEnd(s, i + 1, "colon");
            blank(out, i, ce);
            i = ce;
            continue;
        }

        if (c === "?" && shouldBlankQuestion(s, i, st, varDecl)) {
            out[i] = " ";
            i++;
            continue;
        }

        if (c === "!" && shouldBlankBang(s, i, st)) {
            out[i] = " ";
            i++;
            continue;
        }

        if (c === "<") {
            var ge = genericEnd(s, i);
            if (ge > i && shouldStripGeneric(s, i, ge)) {
                blank(out, i, ge);
                i = ge;
                continue;
            }
        }

        if (varDecl && c === "=" && sameDepth(varDecl)) {
            varDecl.assigned = true;
        }

        if (varDecl && c === "," && sameDepth(varDecl)) {
            varDecl.assigned = false;
        }

        if (varDecl && c === ";" && sameDepth(varDecl)) {
            varDecl = null;
        }

        i++;
    }

    return out.join("");

    function markDepth(assigned) {
        return {
            p: depth(st, "("),
            b: depth(st, "{"),
            k: depth(st, "["),
            assigned: assigned
        };
    }

    function sameDepth(d) {
        return d.p === depth(st, "(") && d.b === depth(st, "{") && d.k === depth(st, "[");
    }

    function endOldVarDecl() {
        if (!varDecl) {
            return;
        }

        if (depth(st, "(") < varDecl.p || depth(st, "{") < varDecl.b || depth(st, "[") < varDecl.k) {
            varDecl = null;
        }
    }
}

function shouldStripColon(s, i, st, varDecl) {
    var top = st[st.length - 1];
    var e = typeEnd(s, i + 1, "colon");
    var a = nextCode(s, e);
    var p = prevSig(s, i);

    if (top && top.kind === "params") {
        return true;
    }

    if (varDecl && !varDecl.assigned && varDecl.p === depth(st, "(") && varDecl.b === depth(st, "{") && varDecl.k === depth(st, "[")) {
        return true;
    }

    if (top && top.kind === "class") {
        return true;
    }

    if (p === ")" && (s[a] === "{" || starts(s, a, "=>") || s[a] === ";" || s[a] === ",")) {
        return true;
    }

    return false;
}

function shouldBlankQuestion(s, i, st, varDecl) {
    if (s[i + 1] === "." || s[i + 1] === "?") {
        return false;
    }

    var n = nextCode(s, i + 1);
    var c = s[n];

    if (c !== ":" && c !== "," && c !== ")" && c !== "=" && c !== ";" && c !== "(") {
        return false;
    }

    var top = st[st.length - 1];

    if (top && top.kind === "params") {
        return true;
    }

    if (top && top.kind === "class") {
        return true;
    }

    if (varDecl && !varDecl.assigned && varDecl.p === depth(st, "(") && varDecl.b === depth(st, "{") && varDecl.k === depth(st, "[")) {
        return true;
    }

    return false;
}

function shouldBlankBang(s, i, st) {
    if (s[i + 1] === "=") {
        return false;
    }

    var p = prevSig(s, i);
    if (!p || !"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_$)]}'\"`".includes(p)) {
        return false;
    }

    return true;
}

function shouldStripAs(s, i) {
    if (!prevLooksExpression(s, i)) {
        return false;
    }

    if (looksImportAlias(s, i)) {
        return false;
    }

    return true;
}

function shouldStripGeneric(s, i, e) {
    var n = nextCode(s, e);
    var p = prevSig(s, i);

    if (s[n] === "(" || s[n] === "{" || s[n] === "=") {
        return true;
    }

    if (wordAt(s, n, "extends") || wordAt(s, n, "implements")) {
        return true;
    }

    if (!p || "(=:[,{;!".includes(p)) {
        if (s[n] === "(") {
            return true;
        }
    }

    return false;
}

function parenKind(s, i) {
    var e = matching(s, i, "(", ")");
    var n = nextCode(s, e + 1);
    var p = prevWord(s, i);

    if (p === "function" || p === "catch" || p === "constructor") {
        return "params";
    }

    if (s[n] === ":" || s[n] === "{" || starts(s, n, "=>")) {
        return "params";
    }

    return "paren";
}

function braceKind(s, i, pendingClass) {
    var p = prevWord(s, i);
    var c = prevSig(s, i);

    if (pendingClass) {
        return "class";
    }

    if (p === "return" || c === "=" || c === "(" || c === "[" || c === "," || c === ":" || c === "?" || c === ">") {
        return "object";
    }

    return "block";
}

function typeEnd(s, i, mode) {
    var n = s.length;
    var depth = 0;
    var angle = 0;
    var seen = false;

    while (i < n) {
        i = skipWsComments(s, i);

        if (i >= n) {
            return i;
        }

        var c = s[i];

        if (depth === 0 && angle === 0 && seen) {
            if (mode === "colon" && (c === "=" || c === "," || c === ";" || c === ")" || starts(s, i, "=>"))) {
                return i;
            }

            if (mode === "colon" && c === "{") {
                return i;
            }

            if (mode === "colon" && (wordAt(s, i, "of") || wordAt(s, i, "in"))) {
                return i;
            }

            if (mode === "as" && isAsStop(s, i)) {
                return i;
            }
        }

        if (c === '"' || c === "'") {
            i = stringEnd(s, i);
            seen = true;
            continue;
        }

        if (c === "`") {
            i = templateEnd(s, i);
            seen = true;
            continue;
        }

        if (starts(s, i, "//")) {
            i = lineCommentEnd(s, i);
            continue;
        }

        if (starts(s, i, "/*")) {
            i = blockCommentEnd(s, i);
            continue;
        }

        if (isIdStart(c)) {
            i = idEnd(s, i);
            seen = true;
            continue;
        }

        if (c === "<") {
            angle++;
            seen = true;
            i++;
            continue;
        }

        if (c === ">") {
            if (angle > 0) {
                angle--;
                i++;
                continue;
            }

            if (mode === "as") {
                return i;
            }
        }

        if (c === "(" || c === "[" || c === "{") {
            depth++;
            seen = true;
            i++;
            continue;
        }

        if (c === ")" || c === "]" || c === "}") {
            if (depth > 0) {
                depth--;
                i++;
                continue;
            }

            return i;
        }

        if (!seen && c === "{") {
            depth++;
            seen = true;
            i++;
            continue;
        }

        seen = true;
        i++;
    }

    return i;
}

function isAsStop(s, i) {
    var c = s[i];

    if (c === "," || c === ";" || c === ")" || c === "]" || c === "}") {
        return true;
    }

    if (c === "+" || c === "-" || c === "*" || c === "/" || c === "%" || c === "&" || c === "|" || c === "^") {
        return true;
    }

    if (c === "?" || c === ":") {
        return true;
    }

    if (starts(s, i, "&&") || starts(s, i, "||") || starts(s, i, "??") || starts(s, i, "=>")) {
        return true;
    }

    return false;
}

function genericEnd(s, i) {
    var depth = 0;
    var n = s.length;

    while (i < n) {
        var c = s[i];

        if (c === '"' || c === "'") {
            i = stringEnd(s, i);
            continue;
        }

        if (c === "`") {
            i = templateEnd(s, i);
            continue;
        }

        if (starts(s, i, "//")) {
            i = lineCommentEnd(s, i);
            continue;
        }

        if (starts(s, i, "/*")) {
            i = blockCommentEnd(s, i);
            continue;
        }

        if (c === "<") {
            depth++;
        }

        if (c === ">") {
            depth--;
            if (depth === 0) {
                return i + 1;
            }
        }

        if (c === ";" || c === "\n" || c === "\r") {
            return -1;
        }

        i++;
    }

    return -1;
}

function exportDropEnd(s, i) {
    var j = nextWordStart(s, i + 6);
    var w = readWord(s, j);

    if (w === "type" || w === "interface") {
        return statementOrDeclarationEnd(s, j);
    }

    if (w === "declare") {
        return statementEnd(s, i);
    }

    if (w === "default") {
        return 0;
    }

    if (w === "abstract") {
        return 0;
    }

    if (w === "{") {
        var k = nextWordStart(s, j + 1);
        if (readWord(s, k) === "type") {
            return statementEnd(s, i);
        }
    }

    return 0;
}

function importDropEnd(s, i) {
    var j = nextWordStart(s, i + 6);

    if (readWord(s, j) === "type") {
        return statementEnd(s, i);
    }

    return 0;
}

function statementOrDeclarationEnd(s, i) {
    if (readWord(s, i) === "interface") {
        return declarationEnd(s, i);
    }

    return statementEnd(s, i);
}

function declarationEnd(s, i) {
    var b = s.indexOf("{", i);

    if (b < 0) {
        return statementEnd(s, i);
    }

    var e = matching(s, b, "{", "}");

    if (e < b) {
        return statementEnd(s, i);
    }

    e++;

    var n = nextCode(s, e);
    if (s[n] === ";") {
        return n + 1;
    }

    return e;
}

function statementEnd(s, i) {
    var n = s.length;
    var p = 0;
    var b = 0;
    var k = 0;

    while (i < n) {
        var c = s[i];

        if (c === '"' || c === "'") {
            i = stringEnd(s, i);
            continue;
        }

        if (c === "`") {
            i = templateEnd(s, i);
            continue;
        }

        if (starts(s, i, "//")) {
            i = lineCommentEnd(s, i);
            continue;
        }

        if (starts(s, i, "/*")) {
            i = blockCommentEnd(s, i);
            continue;
        }

        if (c === "(") {
            p++;
        }

        if (c === ")") {
            p--;
        }

        if (c === "{") {
            b++;
        }

        if (c === "}") {
            b--;
            if (p <= 0 && b <= 0 && k <= 0) {
                return i + 1;
            }
        }

        if (c === "[") {
            k++;
        }

        if (c === "]") {
            k--;
        }

        if (c === ";" && p <= 0 && b <= 0 && k <= 0) {
            return i + 1;
        }

        if ((c === "\n" || c === "\r") && p <= 0 && b <= 0 && k <= 0) {
            return i;
        }

        i++;
    }

    return i;
}

function implementsEnd(s, i) {
    var n = s.length;
    var p = 0;
    var b = 0;
    var k = 0;

    while (i < n) {
        var c = s[i];

        if (c === '"' || c === "'") {
            i = stringEnd(s, i);
            continue;
        }

        if (c === "`") {
            i = templateEnd(s, i);
            continue;
        }

        if (c === "(") {
            p++;
        }

        if (c === ")") {
            p--;
        }

        if (c === "[") {
            k++;
        }

        if (c === "]") {
            k--;
        }

        if (c === "{") {
            if (p === 0 && b === 0 && k === 0) {
                return i;
            }
            b++;
        }

        if (c === "}") {
            b--;
        }

        i++;
    }

    return i;
}

function isTypeAliasAt(s, i) {
    var j = nextWordStart(s, i + 4);

    if (!isIdStart(s[j])) {
        return false;
    }

    j = idEnd(s, j);
    j = nextCode(s, j);

    if (s[j] === "<") {
        var g = genericEnd(s, j);
        if (g < 0) {
            return false;
        }
        j = nextCode(s, g);
    }

    return s[j] === "=";
}

function looksImportAlias(s, i) {
    var a = statementStart(s, i);
    var w = readWord(s, nextWordStart(s, a));

    if (w === "import") {
        return true;
    }

    if (w !== "export") {
        return false;
    }

    var j = a;
    var brace = false;

    while (j < i) {
        if (s[j] === "=") {
            return false;
        }

        if (s[j] === "{") {
            brace = true;
        }

        j++;
    }

    return brace;
}

function statementStart(s, i) {
    i--;

    while (i > 0) {
        var c = s[i];

        if (c === ";" || c === "\n" || c === "\r") {
            return i + 1;
        }

        i--;
    }

    return 0;
}

function prevLooksExpression(s, i) {
    var p = prevSig(s, i);

    if (!p) {
        return false;
    }

    if ("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_$)]}'\"`".includes(p)) {
        return true;
    }

    return false;
}

function isEraseWord(w) {
    return w === "public" || w === "private" || w === "protected" || w === "readonly" || w === "override" || w === "abstract";
}

function matching(s, i, open, close) {
    var n = s.length;
    var d = 0;

    while (i < n) {
        var c = s[i];

        if (c === '"' || c === "'") {
            i = stringEnd(s, i);
            continue;
        }

        if (c === "`") {
            i = templateEnd(s, i);
            continue;
        }

        if (starts(s, i, "//")) {
            i = lineCommentEnd(s, i);
            continue;
        }

        if (starts(s, i, "/*")) {
            i = blockCommentEnd(s, i);
            continue;
        }

        if (c === open) {
            d++;
        }

        if (c === close) {
            d--;
            if (d === 0) {
                return i;
            }
        }

        i++;
    }

    return -1;
}

function skipWsComments(s, i) {
    while (i < s.length) {
        if (isWs(s[i])) {
            i++;
            continue;
        }

        if (starts(s, i, "//")) {
            i = lineCommentEnd(s, i);
            continue;
        }

        if (starts(s, i, "/*")) {
            i = blockCommentEnd(s, i);
            continue;
        }

        return i;
    }

    return i;
}

function nextCode(s, i) {
    return skipWsComments(s, i);
}

function nextWordStart(s, i) {
    return skipWsComments(s, i);
}

function readWord(s, i) {
    if (!isIdStart(s[i])) {
        return s[i] || "";
    }

    return s.slice(i, idEnd(s, i));
}

function wordAt(s, i, w) {
    if (s.slice(i, i + w.length) !== w) {
        return false;
    }

    return !isIdPart(s[i - 1]) && !isIdPart(s[i + w.length]);
}

function prevSig(s, i) {
    i--;

    while (i >= 0) {
        if (isWs(s[i])) {
            i--;
            continue;
        }

        if (i > 0 && s[i - 1] === "/" && s[i] === "/") {
            i -= 2;
            continue;
        }

        return s[i];
    }

    return "";
}

function prevWord(s, i) {
    i--;

    while (i >= 0 && isWs(s[i])) {
        i--;
    }

    if (i < 0 || !isIdPart(s[i])) {
        return "";
    }

    var e = i + 1;

    while (i >= 0 && isIdPart(s[i])) {
        i--;
    }

    return s.slice(i + 1, e);
}

function depth(st, c) {
    var d = 0;
    var i = 0;

    while (i < st.length) {
        if (st[i].c === c) {
            d++;
        }

        i++;
    }

    return d;
}

function stringEnd(s, i) {
    var q = s[i];

    i++;

    while (i < s.length) {
        if (s[i] === "\\") {
            i += 2;
            continue;
        }

        if (s[i] === q) {
            return i + 1;
        }

        i++;
    }

    return i;
}

function templateEnd(s, i) {
    i++;

    while (i < s.length) {
        if (s[i] === "\\") {
            i += 2;
            continue;
        }

        if (s[i] === "`") {
            return i + 1;
        }

        i++;
    }

    return i;
}

function regexEnd(s, i) {
    i++;

    while (i < s.length) {
        if (s[i] === "\\") {
            i += 2;
            continue;
        }

        if (s[i] === "[") {
            i = regexClassEnd(s, i);
            continue;
        }

        if (s[i] === "/") {
            i++;
            while (isIdPart(s[i])) {
                i++;
            }
            return i;
        }

        i++;
    }

    return i;
}

function regexClassEnd(s, i) {
    i++;

    while (i < s.length) {
        if (s[i] === "\\") {
            i += 2;
            continue;
        }

        if (s[i] === "]") {
            return i + 1;
        }

        i++;
    }

    return i;
}

function regexPossible(s, i) {
    var p = prevSig(s, i);

    if (!p) {
        return true;
    }

    if ("(=:[,{!&|?;+-*%^~<>".includes(p)) {
        return true;
    }

    var w = prevWord(s, i);
    return w === "return" || w === "throw" || w === "case" || w === "delete" || w === "void" || w === "typeof" || w === "yield" || w === "await";
}

function lineCommentEnd(s, i) {
    i += 2;

    while (i < s.length && s[i] !== "\n" && s[i] !== "\r") {
        i++;
    }

    return i;
}

function blockCommentEnd(s, i) {
    i += 2;

    while (i < s.length) {
        if (starts(s, i, "*/")) {
            return i + 2;
        }

        i++;
    }

    return i;
}

function blank(out, a, b) {
    while (a < b) {
        if (out[a] !== "\n" && out[a] !== "\r") {
            out[a] = " ";
        }

        a++;
    }
}

function isIdStart(c) {
    if (!c) {
        return false;
    }

    return /[A-Za-z_$]/.test(c) || c.charCodeAt(0) > 127;
}

function isIdPart(c) {
    if (!c) {
        return false;
    }

    return /[A-Za-z0-9_$]/.test(c) || c.charCodeAt(0) > 127;
}

function idEnd(s, i) {
    i++;

    while (isIdPart(s[i])) {
        i++;
    }

    return i;
}

function isWs(c) {
    return c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\v" || c === "\f";
}

function starts(s, i, x) {
    return s.slice(i, i + x.length) === x;
}

function runScripts(root) {
    var doc = root || global.document;

    if (!doc) {
        return Promise.resolve([]);
    }

    var list = Array.prototype.slice.call(doc.querySelectorAll("script")).filter(isTypeScriptScript);
    var p = Promise.resolve([]);
    var i = 0;

    while (i < list.length) {
        p = p.then(runOne(list[i]));
        i++;
    }

    return p;
}

function runOne(tag) {
    return function runOneThunk(done) {
        return runScript(tag).then(function addResult(result) {
            done.push(result);
            return done;
        });
    };
}

function isTypeScriptScript(tag) {
    if (tag.dataset && tag.dataset.notbabelDone) {
        return false;
    }

    return rxTypes.indexOf((tag.type || "").toLowerCase()) >= 0;
}

function runScript(tag) {
    tag.dataset.notbabelDone = "1";

    if (tag.src) {
        return fetch(tag.src).then(function fetched(r) {
            return r.text();
        }).then(function gotText(text) {
            return inject(tag, text);
        });
    }

    return Promise.resolve(inject(tag, tag.textContent || ""));
}

function inject(tag, text) {
    var code = strip(text);
    var doc = tag.ownerDocument;
    var node = doc.createElement("script");
    var source = tag.src || doc.URL;

    if (tag.dataset && (tag.dataset.type === "module" || tag.dataset.module !== undefined)) {
        node.type = "module";
    }

    if (tag.nonce) {
        node.nonce = tag.nonce;
    }

    node.textContent = code + "\n//# sourceURL=" + source + "#notbabel";
    tag.after(node);
    return node;
}

function autoRun() {
    if (!global.document) {
        return;
    }

    if (global.document.readyState === "loading") {
        global.document.addEventListener("DOMContentLoaded", runAutoScripts);
        return;
    }

    runAutoScripts();
}

function runAutoScripts() {
    runScripts(global.document);
}

var api = {
    strip: strip,
    runScripts: runScripts,
    runScript: runScript
};

if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
}

global.notbabel = api;
autoRun();

})(typeof globalThis !== "undefined" ? globalThis : this);
