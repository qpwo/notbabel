notbabel
========

A single-file, zero-dependency TypeScript type stripper for the browser.

It finds `<script type="text/typescript">` tags, strips all type syntax, and injects the resulting plain JavaScript back into the page.

It works by replacing TypeScript syntax with whitespace, not by deleting it. This preserves line and column numbers, so error messages in the developer console point to the correct location in your original code.

This is not a full compiler. It does not check types. It is a small, fast scanner designed for single-file HTML projects.


Usage
-----

Copy the example below into an `.html` file and open it in your browser.

<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>notbabel example</title>
<script src="https://cdn.jsdelivr.net/gh/qpwo/notbabel@25f6182/notbabel.min.js"></script>
</head>
<body>

<h1>Result: <span id="result"></span></h1>

<script type="text/typescript">
interface User {
    name: string;
}

const user: User = { name: "World" };

function greet<T extends User>(person: T): string {
    return `Hello, ${person.name}!`;
}

const result: string = greet(user);
document.getElementById("result")!.textContent = result;
</script>

</body>
</html>
