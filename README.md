# URL Query Parameter Editor

A single-page tool for editing an `http` or `https` URL part by part. Open `index.html` in a browser; there's no build step or dependencies.

1. Paste a URL. It's split into its base URL (scheme, login if there is one, host and path), its query (after `?`) and its fragment (after `#`).
2. Edit any part. Query and fragment parameters, and the fragment's anchor or route, can also be added and removed. Untick a row's **On** box to leave it out of the URL without deleting it; tick it again to put it back. The URL field and the output update as you type.
3. Copy the result.

The fragment (after `#`) is read either by the browser or by the site's JavaScript, and a URL has only one:

- An **anchor** such as `#User_interface` is read by the browser, which scrolls to the element with that ID.
- **Parameters** such as `#company=Affirm&location=Toronto` are read by the site's JavaScript, if it supports them.
- A **route** such as `#/jobs?company=Affirm` is also read by the site's JavaScript.

Putting parameters after an anchor (`#header?key=value`) stops the browser from scrolling, so with an anchor present the editor offers to add parameters to the query instead (`?key=value#header`). If a fragment already mixes the two, it says so and offers to move the parameters to the query or turn the anchor into a route.

Anything you don't touch keeps its exact text: order, duplicates, valueless keys like `?flag`, empty pieces like `&&` or a trailing `?`, and existing encoding. The browser's URL parser normalizes a few characters when you paste (for example a literal space becomes `%20`), so those come out in that normalized form. A parameter you edit is re-encoded with `encodeURIComponent`. In the editor, `+` is shown as a space.

## Tests

`node --test "tests/*.test.mjs"` drives `index.html` in headless Google Chrome with real clicks and typing, using Node's built-in test runner. It needs Node 22 or later and Chrome; set `CHROME_PATH` if Chrome isn't in a standard place. There's nothing to install. The same tests run on every pull request.
