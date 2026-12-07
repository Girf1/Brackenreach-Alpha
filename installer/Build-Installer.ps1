[CmdletBinding()]
param(
    [ValidatePattern('^[0-9]+\.[0-9]+\.[0-9]+$')]
    [string]$Version = '0.5.0'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$runtime = Join-Path $repoRoot '.runtime'
$output = Join-Path $runtime 'installer'
$downloads = Join-Path $output 'downloads'
foreach ($path in @($runtime, $output, $downloads)) {
    if (Test-Path -LiteralPath $path) {
        if ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw 'Build and download directories must be ordinary local directories.'
        }
    } else {
        New-Item -ItemType Directory -Path $path | Out-Null
    }
}

function Get-VerifiedDownload {
    param([string]$Url, [string]$Name, [string]$Hash)

    $destination = Join-Path $downloads $Name
    if (Test-Path -LiteralPath $destination) {
        if ((Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash -eq $Hash) {
            return $destination
        }
    }

    $partial = Join-Path $buildDirectory "$Name.download"
    Write-Host "Downloading $Name"
    curl.exe --fail --location --proto '=https' --proto-redir '=https' --retry 2 --silent --show-error --output $partial $Url
    if ($LASTEXITCODE -ne 0) { throw "Download failed for $Name." }
    if ((Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash -ne $Hash) {
        throw "Publisher checksum did not match for $Name."
    }
    Move-Item -LiteralPath $partial -Destination $destination -Force
    return $destination
}

$buildDirectory = Join-Path $output ('build-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $buildDirectory | Out-Null
try {
    # The compiler is a build tool. The player installer fetches Python from python.org.
    $innoSetup = Get-VerifiedDownload `
        -Url 'https://github.com/jrsoftware/issrc/releases/download/is-6_7_2/innosetup-6.7.2.exe' `
        -Name 'innosetup-6.7.2.exe' `
        -Hash '9f27f8386e554eb093336a1ca5c2dcacb7dbf04ab020889491d7ac53c38a12ff'
    $python = (Get-Command python.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    $releaseCheck = Join-Path $PSScriptRoot 'check_release.py'
    & $python -B $releaseCheck --tree $repoRoot
    if ($LASTEXITCODE -ne 0) { throw 'Source failed release checks.' }

    $gameRoot = Join-Path $buildDirectory 'game'
    $fileList = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'release-files.txt')
    foreach ($file in $fileList) {
        if ($file -cnotmatch '^(?:(?:brackenreach|static|graphics(?:/exchange|/unreal(?:/Config|/Content/Python)?)?)/)?[a-zA-Z0-9_][a-zA-Z0-9._-]*$') {
            throw 'Invalid release file path.'
        }
        $target = Join-Path $gameRoot $file
        [IO.Directory]::CreateDirectory((Split-Path -Parent $target)) | Out-Null
        Copy-Item -LiteralPath (Join-Path $repoRoot $file) -Destination $target
    }

    & $python -B $releaseCheck --strict-tree --tree $gameRoot
    if ($LASTEXITCODE -ne 0) { throw 'Staged files failed release checks.' }

    $innoHome = Join-Path $buildDirectory 'inno'
    $compiler = Join-Path $innoHome 'ISCC.exe'
    $compilerLog = Join-Path $buildDirectory 'compiler-setup.log'
    $tool = Start-Process -FilePath $innoSetup -WindowStyle Hidden -Wait -PassThru -ArgumentList @(
        '/PORTABLE=1', '/CURRENTUSER', '/VERYSILENT', '/SUPPRESSMSGBOXES', '/SP-', '/NORESTART', '/NOICONS',
        "/DIR=`"$innoHome`"", "/LOG=`"$compilerLog`""
    )
    if ($tool.ExitCode -ne 0 -or -not (Test-Path -LiteralPath $compiler)) {
        throw "Inno Setup could not prepare the compiler (exit $($tool.ExitCode))."
    }

    $definition = Join-Path $PSScriptRoot 'Brackenreach.iss'
    & $compiler "/DGameVersion=$Version" "/DGameRoot=$gameRoot" "/O$buildDirectory" $definition
    if ($LASTEXITCODE -ne 0) { throw "Installer compilation failed (exit $LASTEXITCODE)." }

    $candidate = Join-Path $buildDirectory 'Brackenreach-Setup.exe'
    & $python -B $releaseCheck --strict-tree --tree $gameRoot --installer $candidate
    if ($LASTEXITCODE -ne 0) { throw 'Installer failed release checks.' }

    $installerPath = Join-Path $output 'Brackenreach-Setup.exe'
    Move-Item -LiteralPath $candidate -Destination $installerPath -Force
    $installer = Get-Item -LiteralPath $installerPath
    [pscustomobject]@{
        Installer = $installer.FullName
        Bytes = $installer.Length
        SHA256 = (Get-FileHash -LiteralPath $installer.FullName -Algorithm SHA256).Hash
    } | Format-List
} finally {
    $resolvedOutput = (Resolve-Path -LiteralPath $output).Path.TrimEnd('\') + '\'
    $resolvedBuild = (Resolve-Path -LiteralPath $buildDirectory).Path
    $workspace = (Resolve-Path -LiteralPath $repoRoot).Path.TrimEnd('\') + '\'
    if ($resolvedOutput.StartsWith($workspace, [StringComparison]::OrdinalIgnoreCase) -and
        $resolvedBuild.StartsWith($resolvedOutput, [StringComparison]::OrdinalIgnoreCase) -and
        -not ((Get-Item -LiteralPath $resolvedBuild -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        Remove-Item -LiteralPath $resolvedBuild -Recurse -Force
    }
}
