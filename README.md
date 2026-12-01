# URL Query Parameter Editor

A single-page tool for editing an `http` or `https` URL part by part. Open `index.html` in a browser; there's no build step or dependencies.

1. Paste a URL. It's split into its base URL (scheme, login if there is one, host and path), its query (after `?`) and its fragment (after `#`).
2. Edit any part. Query and fragment parameters, and the fragment's anchor or route, can also be added and removed. Untick a row's **On** box to leave it out of the URL without deleting it; tick it again to put it back. The URL field and the output update as you type.
3. Copy the result.

Single-page apps often keep their state in the fragment, e.g. `#company=Affirm&location=Toronto`. A plain anchor such as `#section` gets its own Anchor row. Hash-router URLs like `#/jobs?company=Affirm` get a Route row for `/jobs`, followed by the parameters.

Parameters you don't touch keep their order, duplicates, valueless keys like `?flag` and existing encoding. The browser's URL parser normalizes a few characters when you paste (for example a literal space becomes `%20`), so those come out in that normalized form. A parameter you edit is re-encoded with `encodeURIComponent`. In the editor, `+` is shown as a space.
