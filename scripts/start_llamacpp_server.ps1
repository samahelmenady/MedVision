param(
    [ValidateSet("vulkan", "cpu")]
    [string]$Runtime = "vulkan",
    [string]$Device = "Vulkan1",
    [string]$LlamaDir = $env:MEDVISION_LLAMACPP_DIR,
    [string]$ModelPath = $(if ($env:MEDVISION_GGUF_MODEL_PATH) { $env:MEDVISION_GGUF_MODEL_PATH } else { Join-Path (Split-Path -Parent $PSScriptRoot) "models\medgemma-4b-it_Q4_K_M.gguf" }),
    [string]$MmprojPath = $(if ($env:MEDVISION_GGUF_MMPROJ_PATH) { $env:MEDVISION_GGUF_MMPROJ_PATH } else { Join-Path (Split-Path -Parent $PSScriptRoot) "models\mmproj-medgemma-4b-it-F16.gguf" }),
    [string]$ServerHost = "127.0.0.1",
    [int]$Port = 8081,
    [ValidateSet("economic", "standard")]
    [string]$Profile = "economic",
    [int]$ContextSize = 2048,
    [int]$ParallelSlots = 1,
    [int]$GpuLayers = 16,
    [int]$Threads = 6,
    [int]$ThreadsBatch = 6,
    [int]$BatchSize = 512,
    [int]$UBatchSize = 256,
    [ValidateSet("f16", "q8_0", "bf16", "f32", "f8_e4m3", "q4_0", "q4_1", "iq4_nl", "q5_0", "q5_1")]
    [string]$CacheTypeK = "q8_0",
    [ValidateSet("f16", "q8_0", "bf16", "f32", "f8_e4m3", "q4_0", "q4_1", "iq4_nl", "q5_0", "q5_1")]
    [string]$CacheTypeV = "q8_0",
    [ValidateSet("auto", "on", "off")]
    [string]$FlashAttn = "auto",
    [switch]$EnableFit = $true,
    [switch]$NoMmprojOffload,
    [switch]$SkipMemoryCheck,
    [switch]$DryRun
)

if ($LlamaDir) {
    $RuntimeSubdir = Join-Path $LlamaDir $Runtime
    $EffectiveLlamaDir = if (Test-Path (Join-Path $RuntimeSubdir "llama-server.exe")) {
        $RuntimeSubdir
    } else {
        $LlamaDir
    }
    $LlamaExe = Join-Path $EffectiveLlamaDir "llama-server.exe"
    $LlamaCliExe = Join-Path $EffectiveLlamaDir "llama-cli.exe"
} else {
    $FoundServer = Get-Command "llama-server.exe" -ErrorAction SilentlyContinue
    if (-not $FoundServer) {
        throw "llama-server.exe not found. Pass -LlamaDir <path>, set MEDVISION_LLAMACPP_DIR, or add llama-server.exe to PATH."
    }
    $LlamaExe = $FoundServer.Source
    $EffectiveLlamaDir = Split-Path -Parent $LlamaExe
    $LlamaCliExe = Join-Path $EffectiveLlamaDir "llama-cli.exe"
}
if (-not (Test-Path $LlamaExe)) {
    throw "llama-server.exe not found at $LlamaExe"
}
if (-not (Test-Path $ModelPath)) {
    throw "GGUF model not found at $ModelPath"
}
if (-not (Test-Path $MmprojPath)) {
    throw "mmproj file not found at $MmprojPath"
}

$EffectiveContextSize = if ($PSBoundParameters.ContainsKey("ContextSize")) {
    $ContextSize
} elseif ($Profile -eq "standard") {
    4096
} else {
    2048
}

$UseEconomicDefaults = ($Profile -eq "economic")

if (-not $SkipMemoryCheck) {
    try {
        $OsInfo = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction Stop
        $FreeRamGiB = [math]::Round(($OsInfo.FreePhysicalMemory * 1KB) / 1GB, 2)
        $TotalRamGiB = [math]::Round(($OsInfo.TotalVisibleMemorySize * 1KB) / 1GB, 2)
        Write-Host "[Memory Preflight] Host RAM: ${FreeRamGiB} GiB free / ${TotalRamGiB} GiB total"
        if ($FreeRamGiB -lt 3.5) {
            Write-Warning "Low free host RAM (${FreeRamGiB} GiB). Memory thresholds are advisory only and do not guarantee successful model loading."
        }
    } catch {
        Write-Warning "Host RAM check skipped: $($_.Exception.Message)"
    }

    if ($Runtime -eq "vulkan" -and (Test-Path $LlamaCliExe)) {
        try {
            $DeviceLines = & $LlamaCliExe --list-devices 2>$null | Select-String -Pattern "^\s*Vulkan\d+:"
            foreach ($Line in $DeviceLines) {
                $Trimmed = $Line.Line.Trim()
                if (-not $Device -or $Trimmed -like "${Device}:*") {
                    Write-Host "[Memory Preflight] Device: $Trimmed"
                }
            }
        } catch {
            Write-Warning "Vulkan device memory check skipped: $($_.Exception.Message)"
        }
    }
}

$ServerArgs = @(
    "-m", $ModelPath,
    "--mmproj", $MmprojPath,
    "--host", $ServerHost,
    "--port", "$Port",
    "-c", "$EffectiveContextSize",
    "-t", "$Threads",
    "-tb", "$ThreadsBatch",
    "-b", "$BatchSize"
)

if ($UseEconomicDefaults -or $PSBoundParameters.ContainsKey("ParallelSlots")) {
    $ServerArgs += @("-np", "$ParallelSlots")
}
if ($UseEconomicDefaults -or $PSBoundParameters.ContainsKey("UBatchSize")) {
    $ServerArgs += @("-ub", "$UBatchSize")
}
if ($UseEconomicDefaults -or $PSBoundParameters.ContainsKey("CacheTypeK")) {
    $ServerArgs += @("-ctk", $CacheTypeK)
}
if ($UseEconomicDefaults -or $PSBoundParameters.ContainsKey("CacheTypeV")) {
    $ServerArgs += @("-ctv", $CacheTypeV)
}

$ServerArgs += @(
    "--jinja",
    "-fa", $FlashAttn
)

if ($Runtime -eq "vulkan") {
    if ($Device) {
        $ServerArgs += @("-dev", $Device)
    }
    if ($EnableFit) {
        $ServerArgs += @("-fit", "on")
        if ($PSBoundParameters.ContainsKey("GpuLayers") -and $GpuLayers -gt 0) {
            $ServerArgs += @("-ngl", "$GpuLayers")
        }
    } elseif ($GpuLayers -ne 0) {
        $ServerArgs += @("-ngl", "$GpuLayers")
    }
}

# Experimental toggle: disabling mmproj GPU offload keeps vision projector weights in host RAM instead of VRAM.
if ($NoMmprojOffload) {
    $ServerArgs += "--no-mmproj-offload"
}

Write-Host "Starting llama-server ($Runtime, profile=$Profile, ctx=$EffectiveContextSize, device=$Device) on http://${ServerHost}:${Port}..."
if ($DryRun) {
    Write-Host "[DryRun] $LlamaExe $($ServerArgs -join ' ')"
    return
}

& $LlamaExe @ServerArgs
