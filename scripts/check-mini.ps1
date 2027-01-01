param([string]$DevTools = $env:WECHAT_DEVTOOLS, [string]$ProjectRoot = (Join-Path $PSScriptRoot '..'))
$ErrorActionPreference = 'Stop'
if (-not $DevTools) {
  throw 'Specify -DevTools with the root path of WeChat DevTools.'
}
$bin = Join-Path $DevTools 'code\package.nw\node_modules\wcc-exec'
Push-Location -LiteralPath $ProjectRoot
try {
  $project = Get-Content -LiteralPath project.config.json -Encoding UTF8 -Raw | ConvertFrom-Json
  if ($project.miniprogramRoot -notin @('','./')) { throw 'Expected the project root to contain app.json' }
  foreach ($js in @('app.js','utils/config.js','utils/lib.js')) {
    node --check $js
    if ($LASTEXITCODE) {throw "Invalid script $js"}
  }
  $config = Get-Content -LiteralPath app.json -Encoding UTF8 -Raw | ConvertFrom-Json
  foreach ($tab in $config.tabBar.list) {
    if ($tab.pagePath -notin $config.pages) {throw 'Unregistered tabBar page'}
    foreach ($icon in @($tab.iconPath,$tab.selectedIconPath)) {
      if ((Get-Item -LiteralPath $icon).Length -gt 40960) {throw "Large icon $icon"}
    }
  }
  $files = foreach ($page in $config.pages) {
    $path = './' + $page
    Get-Content -LiteralPath ($path + '.json') -Encoding UTF8 -Raw | ConvertFrom-Json | Out-Null
    node --check ($path + '.js')
    if ($LASTEXITCODE) { throw "JS check failed for $page" }
    $path + '.wxml'
  }
  & (Join-Path $bin 'wcc.exe') $files | Out-Null
  if ($LASTEXITCODE) { throw 'WXML compilation failed' }
  $styles = @('./app.wxss') + @($config.pages | ForEach-Object { './' + $_ + '.wxss' })
  & (Join-Path $bin 'wcsc.exe') $styles | Out-Null
  if ($LASTEXITCODE) { throw 'WXSS compilation failed' }
  Write-Output "PASS $($files.Count) pages, WXML and WXSS"
} finally {
  Pop-Location
}
