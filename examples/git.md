---
title: "Overview: where is my change? Git's three places"
type: overview
approach: technical
idea: What you committed is whatever was staged
format: mystery
home: board
---

## title: You committed. Why is your change not in it? | Git keeps every file in three places
icon: 🗂️

You changed a file, and you committed. But the change is not there.

## home: Three places, one file
- 📁 Folder | what you edit
- 📋 Staged | what the next commit gets
- 🗄️ Commit | what is saved
- 📄 app.ts: one in Folder
- 📄 app.ts: one in Staged
- 📄 app.ts: one in Commit

Nothing is broken. Git keeps every file in three places, and right after a commit, all three hold the same. {pause 0.4} Now you edit it. {app.ts in Folder: set "two"} Only the file in your folder changes.

## terminal: Choose what goes in
```
$ git add app.ts
```

Then you run git add. What does that really do?

## home: git add makes a copy

{app.ts in Folder: copy to Staged} It copies the file, as it is right now, to what is staged. {pause 0.7} And here is the trap. {app.ts in Folder: set "three"} You edit the file once more. {Staged: glow} What is staged does not follow. It is a copy.

## terminal: Git tells you, in two letters
```
$ git status --short
MM app.ts
$ git commit -m "Second version"
[main 6ae58d9] Second version
```

Git status shows it, with two Ms. Changed and staged, and then changed again. If you commit now, which version is saved?

## home: The commit takes what is staged

{app.ts in Staged: copy to Commit} The commit takes what is staged: {Commit: glow} version two. {pause 0.6} {app.ts in Folder: glow} Version three is still only in your folder. {pause 0.4} It is not lost. {app.ts in Folder: copy to Staged} Add it, {app.ts in Staged: copy to Commit} commit again, and it is saved as well.

## home: Where is my change?

So. What you edited {Folder: glow} is only in your folder. What you added {Staged: glow} is a copy, as it was at that moment. And what you committed
{Commit: glow} is whatever was staged. When in doubt, ask git status.
