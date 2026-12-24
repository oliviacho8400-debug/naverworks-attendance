# 북마크 버전 빌드 (node 불필요, Windows PowerShell 5.1 이상)
#
#   # 호스팅용 (자동 업데이트 로더 북마크):
#   powershell -ExecutionPolicy Bypass -File bookmarklet\build.ps1 -BaseUrl https://<github-user>.github.io/naverworks-attendance -OutDir docs
#   # 호스팅 전 테스트용 (코드 전체를 담은 자체 완결 북마크):
#   powershell -ExecutionPolicy Bypass -File bookmarklet\build.ps1 -Inline
#
# 출력 (OutDir, 기본 dist):
#   nwatt.js             앱 코드 전체 (호스팅할 파일. 로더 북마크가 매번 이걸 불러옴)
#   install.html         팀 배포 페이지. -BaseUrl 이 있으면 로더 북마크, 없거나 -Inline 이면 자체 완결 북마크
#   bookmarklet.txt      install.html 에 들어간 북마크 URL 원문
# 테스트용 (커밋 안 함): tests\generated\bm-test.js
param(
  [string]$BaseUrl = "",
  [string]$OutDir = "dist",
  [switch]$Inline
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding $false
$BaseUrl = $BaseUrl.TrimEnd("/")
if (-not $BaseUrl) { $Inline = $true }

# 확장과 같은 모듈 (순서 중요). chrome.storage 는 shim.js 가 localStorage 로 대신한다.
$files = @(
  "bookmarklet\shim.js",
  "src\holidays.js",
  "src\calc.js",
  "src\early-leave.js",
  "src\settings.js",
  "src\adapters\index.js",
  "src\adapters\naverworks.js",
  "src\render.js",
  "bookmarklet\main.js"
)

$version = Get-Date -Format "yyyy.MM.dd-HHmm"
$parts = foreach ($f in $files) {
  $src = [System.IO.File]::ReadAllText((Join-Path $root $f), $utf8)
  $src = $src -replace "(?m)^[ \t]*//.*(\r?\n|$)", ""   # 줄 전체 주석 제거
  $src = $src -replace "(?m)^[ \t]+", ""                # 들여쓰기 제거
  $src = $src -replace "\r", ""
  $src
}
# 하나의 함수로 감싸 페이지 전역을 건드리지 않는다. 함수 결과가 undefined 라 페이지가 바뀌지 않음.
$code = "(function(){`n" + ($parts -join "`n") + "`n})();"
$code = $code.Replace("const NS = {};", "const NS = {NWATT_BM_VERSION:`"$version`"};")

# 자체 완결 북마크: 브라우저는 실행 전에 %XX 를 풀고, 주소 안의 줄바꿈·탭은 지워 버리므로
# % 와 줄바꿈·탭·# 만 인코딩하고 나머지(한글 포함)는 그대로 둔다.
function InlineHref([string]$js) {
  return "javascript:" + $js.Replace("%", "%25").Replace("`n", "%0A").Replace("`t", "%09").Replace("#", "%23")
}
# 로더 북마크: nwatt.js 를 매번 새로 불러옴 (?v= 로 캐시 무시). 열려 있으면 nwatt.js 가 닫기 처리.
function LoaderHref([string]$base) {
  return 'javascript:(()=>{const s=document.createElement("script");s.src="' + $base + '/nwatt.js?v="+Date.now();s.onload=()=>s.remove();document.head.appendChild(s)})()'
}

$inlineHref = InlineHref $code
$href = if ($Inline) { $inlineHref } else { LoaderHref $BaseUrl }

$dist = Join-Path $root $OutDir
New-Item -ItemType Directory -Force $dist | Out-Null
[System.IO.File]::WriteAllText((Join-Path $dist "nwatt.js"), $code, $utf8)
[System.IO.File]::WriteAllText((Join-Path $dist "bookmarklet.txt"), $href, $utf8)

$attr = $href.Replace("&", "&amp;").Replace('"', "&quot;").Replace("<", "&lt;").Replace(">", "&gt;")
$mode = if ($Inline) { "자체 완결 북마크 (업데이트 시 다시 설치)" } else { "자동 업데이트 북마크" }
$tpl = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot "install.template.html"), $utf8)
$note = if ($Inline) { "이 버전은 새 버전이 나오면 북마크바의 기존 버튼을 지우고(오른쪽 클릭 → 삭제) 새 페이지에서 다시 끌어다 놓아야 해요." } else { "다시 설치할 필요 없어요. 북마크를 누를 때마다 자동으로 최신 버전이 열려요." }
$html = $tpl.Replace("{{HREF}}", $attr).Replace("{{VERSION}}", "$version · $mode").Replace("{{UPDATE_NOTE}}", $note)
[System.IO.File]::WriteAllText((Join-Path $dist "install.html"), $html, $utf8)

# 테스트용: 자체 완결 URL + 이 PC 의 dist 를 가리키는 로더 URL
$gen = Join-Path $root "tests\generated"
New-Item -ItemType Directory -Force $gen | Out-Null
$localBase = "file:///" + ($dist -replace "\\", "/")
$test = "window.NWATT_BM_HREF = " + ($inlineHref | ConvertTo-Json -Compress) + ";`n" +
        "window.NWATT_LOADER_HREF = " + ((LoaderHref $localBase) | ConvertTo-Json -Compress) + ";`n"
[System.IO.File]::WriteAllText((Join-Path $gen "bm-test.js"), $test, $utf8)

Write-Host ("nwatt.js: {0:N0} chars, inline bookmarklet: {1:N0} chars, install.html bookmark: {2:N0} chars ({3})" -f $code.Length, $inlineHref.Length, $href.Length, $(if ($Inline) { "inline" } else { "loader" }))
Write-Host "-> $dist"
