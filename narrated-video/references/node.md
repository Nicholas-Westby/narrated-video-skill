# Node without admin rights

The skill needs Node 22.18 or newer (24 is best). It runs the TypeScript files directly; nothing is compiled and nothing is
installed globally. First see what is there:

```bash
node --version
```

Also look for one that is not on the PATH: `~/.local/node/bin/node`, `~/.nvm/versions/node/*/bin/node`,
`%LOCALAPPDATA%\node\node.exe`, `%LOCALAPPDATA%\Programs\nodejs\node.exe`. If there is none, or it is too old, unpack an official
archive into the user's own folder (30 MB). It needs no installer, no admin rights and no change to the PATH. Ask the
user before you download it.

**macOS and Linux**

```bash
base=https://nodejs.org/dist/latest-v24.x
os=$(uname -s | tr A-Z a-z); arch=$(uname -m | sed 's/x86_64/x64/;s/aarch64/arm64/')
mkdir -p ~/.local/node && cd ~/.local/node
curl -fsSL $base/SHASUMS256.txt | grep "node-v[0-9.]*-$os-$arch.tar.gz" > sum
file=$(awk '{print $2}' sum); curl -fsSLO "$base/$file"
(sha256sum -c sum || shasum -a 256 -c sum) && tar xzf "$file" --strip-components 1 && rm "$file" sum
~/.local/node/bin/node --version
```

**Windows (PowerShell)**

```powershell
$base = "https://nodejs.org/dist/latest-v24.x"; $arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64" } else { "x64" }
$dir = "$env:LOCALAPPDATA\node"; New-Item -ItemType Directory -Force $dir | Out-Null
$sum, $file = (curl.exe -fsSL "$base/SHASUMS256.txt" | Select-String "node-v[\d.]+-win-$arch\.zip").Line -split "\s+"
curl.exe -fsSL -o "$dir\$file" "$base/$file"
if ((Get-FileHash "$dir\$file").Hash -ne $sum) { throw "the download is damaged" }
& "$env:SystemRoot\System32\tar.exe" -xf "$dir\$file" -C $dir --strip-components=1
if ($?) { Remove-Item "$dir\$file" }
& "$dir\node.exe" --version
```

From then on use the full path in place of `node`: `~/.local/node/bin/node …/scripts/nv.ts build x.md`, in PowerShell with `&` in
front. The skill finds npm next to the Node that runs it and passes the same Node on to everything it starts.

If nodejs.org is blocked, any of these is as good: a Node that came with another tool, the company's software portal,
`conda install -c conda-forge nodejs`, or an archive that the user copies over from another computer.
