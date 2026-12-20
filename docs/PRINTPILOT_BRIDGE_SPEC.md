# PrintPilot Local Desktop Bridge Specification (v1)

This document defines the local HTTP loopback protocol used by the **PrintPilot Full Page Capture** browser extension to hand off captured PDFs directly into the **PrintPilot for Windows** Send window — with zero cloud relays and zero broad browser host permissions.

---

## Architecture & Security Model

- **Bind address:** `127.0.0.1` ONLY (never `0.0.0.0` or LAN interfaces).
- **Default port:** `5077` (configurable in extension Options).
- **Compatibility:** The extension requires the two bridge routes below. The Desktop admin panel and its `/api/admin/health` route can be running on the same port even when the installed Desktop version does not implement the extension bridge.
- **Privacy:** Documents never leave the user's machine.
- **User control:** PrintPilot **must never auto-send an email** when receiving a PDF over the bridge. It must always open/focus the **Send / Compose** window with the PDF attached so the user can review recipients and click Send.
- **CORS & Private Network Access:** Because the extension intentionally avoids requesting `<all_urls>` or `host_permissions` in Manifest V3, the local bridge must return CORS headers on `OPTIONS`, `GET`, and `POST`:

```http
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Content-Type, X-PrintPilot-Source, X-PrintPilot-Client-Version
Access-Control-Allow-Private-Network: true
```

> **Production tightening tip:** Once published to Chrome Web Store and Microsoft Edge Add-ons, you can restrict `Access-Control-Allow-Origin` to the exact official extension origins (`chrome-extension://<chrome-store-id>` and `chrome-extension://<edge-store-id>`) plus allow unpacked dev builds during local testing.

---

## Endpoints

### 1. `GET /api/v1/health`

Used by the extension to detect whether PrintPilot is installed and running.

**Response (`200 OK`, `application/json`):**

```json
{
  "app": "PrintPilot",
  "version": "1.5.0",
  "bridgeVersion": "1",
  "ready": true
}
```

---

### 2. `POST /api/v1/compose`

Receives a generated PDF and opens PrintPilot's Send window with the PDF pre-attached.

**Request (`multipart/form-data`):**

| Field | Type | Description |
|---|---|---|
| `file` | binary (`application/pdf`) | Generated multi-page or full-image PDF |
| `title` | string | Webpage title (UTF-8) — ideal for pre-filling email subject |
| `sourceUrl` | string | Source webpage URL |
| `capturedAt` | string | ISO-8601 capture timestamp |
| `paperSize` | string | Selected paper size ID (e.g. `a4-portrait`, `letter-portrait`) |
| `pageCount` | string (integer) | Number of pages in the PDF |

**Validation recommended on PrintPilot Desktop:**

1. Verify remote endpoint is loopback (`IPAddress.IsLoopback`).
2. Reject PDFs larger than `50 MiB` (`413 Payload Too Large`).
3. Verify the uploaded `file` starts with `%PDF-` magic bytes (`400 Bad Request` otherwise).
4. Sanitize `filename` (strip path separators) and save into PrintPilot's temp spool folder.
5. Open/bring PrintPilot's Send window to the foreground with that PDF attached.

**Response (`200 OK`, `application/json`):**

```json
{
  "ok": true,
  "jobId": "pp-ext-20261211-9a8f"
}
```

---

The extension reads the client version from the active browser manifest. It checks for a positive `ok` and a job identifier containing 1–128 ASCII letters, digits, underscores or hyphens, starting with a letter or digit. An invalid success response, timeout (30 seconds), network failure or server error leaves the result unconfirmed. Do not retry automatically.

Editing a capture does not update a previously opened draft. The viewer tracks attempted transfers, blocks automatic repeats, and asks the user to close the previous draft without sending before explicitly handing off the updated PDF.

## Reference Windows (.NET / C#) Listener Sketch

```csharp
// Minimal Kestrel / HttpListener sketch for PrintPilot Windows app
var builder = WebApplication.CreateBuilder();
builder.WebHost.UseUrls("http://127.0.0.1:5077");

var app = builder.Build();

app.Use(async (ctx, next) =>
{
    ctx.Response.Headers["Access-Control-Allow-Origin"] = "*";
    ctx.Response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    ctx.Response.Headers["Access-Control-Allow-Headers"] =
        "Content-Type, X-PrintPilot-Source, X-PrintPilot-Client-Version";
    ctx.Response.Headers["Access-Control-Allow-Private-Network"] = "true";

    if (ctx.Request.Method == "OPTIONS")
    {
        ctx.Response.StatusCode = 204;
        return;
    }
    await next();
});

app.MapGet("/api/v1/health", () => Results.Ok(new
{
    app = "PrintPilot",
    version = "1.5.0",
    bridgeVersion = "1",
    ready = true
}));

app.MapPost("/api/v1/compose", async (HttpRequest req) =>
{
    if (!req.HasFormContentType)
        return Results.BadRequest(new { error = "Expected multipart/form-data" });

    var form = await req.ReadFormAsync();
    var file = form.Files.GetFile("file");
    if (file is null || file.Length == 0 || file.Length > 50 * 1024 * 1024)
        return Results.BadRequest(new { error = "Invalid PDF file" });

    var safeName = Path.GetFileName(file.FileName);
    var tempPath = Path.Combine(Path.GetTempPath(), "PrintPilot", "ExtensionInbox", $"{Guid.NewGuid():N}-{safeName}");
    Directory.CreateDirectory(Path.GetDirectoryName(tempPath)!);

    await using (var fs = File.Create(tempPath))
    {
        await file.CopyToAsync(fs);
    }

    // Verify %PDF- header
    var header = new byte[5];
    await using (var check = File.OpenRead(tempPath))
    {
        if (await check.ReadAsync(header) < 5 || System.Text.Encoding.ASCII.GetString(header) != "%PDF-")
        {
            File.Delete(tempPath);
            return Results.BadRequest(new { error = "File is not a valid PDF" });
        }
    }

    var title = form["title"].ToString();
    // Dispatch to PrintPilot UI thread: OpenSendWindow(pdfPath: tempPath, suggestedSubject: title);

    return Results.Ok(new { ok = true, jobId = Path.GetFileNameWithoutExtension(tempPath) });
});
```

---

## Local Testing Without PrintPilot Installed

Run the included mock bridge server from this repository:

```bash
npm run mock:bridge
```

Captured PDFs sent from the extension will be saved into `./.mock-printpilot-inbox/` and logged to the console.
If PrintPilot is already using port 5077, set `PRINTPILOT_PORT` to another port before starting the mock and enter that same address in extension Options.
