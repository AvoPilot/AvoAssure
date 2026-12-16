AVO ASSURE - RUN LOCALLY
========================

What is in this folder
  index.html             The Avo Assure application (single file)
  jszip.min.js           Library used to create Word documents and zip files (bundled, works offline)
  pdf.min.js, pdf.worker.min.js   Library used to read PDF documents (bundled, works offline)
  avo-assure-logo.svg    Avo Assure logo
  serve.ps1              Local web server (built-in Windows PowerShell, nothing to install)
  Start Avo Assure.bat   Double-click launcher for serve.ps1
  Start Live Recorder.bat      Installs (first time) and starts the live recorder
  recorder-bridge.js           The live recorder: runs steps in a real browser
  integrations.js              Connections to Azure DevOps, Jira, Zephyr Scale and Xray (used by the live recorder)
  d365live.js                  Live Dynamics 365 discovery and Microsoft release notes for the Fit Check (used by the live recorder)
  Record with Playwright.bat   Playwright's own recorder, for importing scripts

How to start (Windows)
  1. Unzip this folder anywhere, for example C:\AvoAssure
  2. Double-click "Start Avo Assure.bat"
     or, in PowerShell inside the folder, run:
       powershell -ExecutionPolicy Bypass -File .\serve.ps1
  3. Your browser opens Avo Assure, normally at http://localhost:8080.
     If 8080 is used by another program, the next free port is used
     automatically (shown in the window) and remembered for next time.
  4. Start the live recorder: double-click "Start Live Recorder.bat"
     (first time it installs Node.js packages and a browser; needs Node.js 18+).
  5. Sign in. Password for all demo accounts: avoassure
     Admin:   click "Administrator sign-in", then admin@contoso.com
              Admins see only the Admin panel: Knowledge Hub (business rules,
              live D365 configuration), Overview (connect D365, Fit Check,
              readiness, release impact), User management, Versions and audit,
              Bring your own LLM, RSAT migration.
     Expert:  sanjeev@contoso.com
              Start a workspace and choose the applications, then Plan, Author,
              Execute, Insights. Build understanding also reads the Knowledge Hub.
              In Author, the Reusable library holds the D365 accelerators; in
              Test data, ask for data, e.g. "Add 3 more customers".
  Try it without a sandbox: in Overview choose "Avo demo sandbox".

Options
  Choose a port:       powershell -ExecutionPolicy Bypass -File .\serve.ps1 -Port 9090
                       (or delete port.txt to let it choose again)
  Don't open browser:  powershell -ExecutionPolicy Bypass -File .\serve.ps1 -NoBrowser
  Stop the server:     press Ctrl+C in the PowerShell window

If Windows blocks the script
  Right-click serve.ps1 > Properties > tick "Unblock" > OK, then try again.
  The launcher already uses -ExecutionPolicy Bypass for this process only;
  it does not change your system settings.

Where your data is kept
  Everything is stored in this browser on this computer, per address
  (for example http://localhost:8080). A different port or browser starts with
  empty data, which is why the chosen port is remembered in port.txt.
  "Clear all data" (bottom of the left panel, administrators) resets it.

Good to know
  - The server only accepts connections from this computer (localhost).
  - This is a prototype: connections to Azure DevOps, Jira and other tools, the AI
    recorder, self-heal and impact scans are simulated. Sign-in and permissions run
    in the browser and are not a security boundary.
  - Fonts load from Google Fonts when online; offline, the system font is used.

Recording live tests with Playwright
  1. Install Node.js (LTS) once from https://nodejs.org
  2. Double-click "Record with Playwright.bat". The first run installs Playwright
     and its browser into the "recorder" folder (a few minutes, needs internet).
  3. Enter the application URL and a name. A browser opens: sign in, do your test,
     then close the browser. The script is saved in the "recordings" folder.
  4. In Avo Assure: Author > play icon "Import Playwright recording" > choose the file.
     Each action becomes a step; typed values become test data; the real Playwright
     locator is kept on each element. Choose an environment first (Record > Environment)
     so URLs become ${BASE_URL} and work in any environment.

  Your sign-in is saved in recordings\.signin-state.json so you don't sign in every time.
  It contains session cookies: don't share it, and delete it to sign out.

Live runs: Record runs your test in a real browser
  1. Install Node.js (LTS) once from https://nodejs.org
  2. Double-click "Start Live Recorder.bat" once. It installs Playwright (first
     time only) and starts the live recorder. Leave its window open.
     After that, "Start Avo Assure.bat" starts the live recorder for you.
  3. In Author, open a test case and click Record. The banner shows
     "Live recorder connected". Choose an environment (enter the password for
     this session) and click "Run live and record".
  4. A browser opens and runs each step. If a step is stuck, it waits for you
     (Admin settings > wait time, default 15 seconds): do the step in the browser
     and Avo Assure captures it, fixes the step and continues. "Record more steps"
     captures new steps after the run. "Save and close" stores everything.

  The live recorder only accepts requests from Avo Assure on this computer
  (localhost). It works with web applications (D365, Fiori, Fusion, Salesforce).

Work items and publishing (Azure DevOps, Jira, Zephyr Scale, Xray)
  Connections run through the live recorder, so start Avo Assure with
  "Start Avo Assure.bat" (with the live recorder installed).
  Plan > Add knowledge > Work items: pick the tool, enter the URL, project and
  token, and Connect. Choose test plans, test cases, user stories or epics and
  Import selected. Test plans bring in their test cases with steps.
  Plan > Publish > Publish to test management: approved tests are created in
  the tool with their steps, priority and risk tags.
  Tokens are used for the session only and are never saved.
  Needed permissions: Azure DevOps personal access token with Work Items (read,
  and write to publish) and Test Management (read). Jira Cloud: your email and
  an API token. Jira Server/Data Center: leave the email empty and use a
  personal access token. Zephyr Scale Cloud: an API access token. Xray Cloud:
  a client ID and secret.
  SAP Cloud ALM: export to Excel or CSV and add the file under Upload.
  Behind a company proxy: if Connect reports that the server can't be reached,
  ask IT to allow direct HTTPS access from your computer to the tool's URL.

EXECUTE AND INSIGHTS
--------------------
Execute runs your Author test cases through the live recorder ("Start Live Recorder.bat" must be open).
The first start after this update also installs Firefox, Safari (WebKit) and email support.
Chrome and Edge use the browsers already installed on this computer.

Run an exported execution list without the app (scheduler, CI, Docker, Harness):
  set AVO_BASE_URL=https://your-environment
  set AVO_USER=your.user
  set AVO_PASSWORD=********
  node recorder-bridge.js --run my-list.avo.json --out avo-reports [--workers 4] [--browser chromium,firefox] [--headed]
Results: avo-reports\report.html, junit.xml and results.json. The exit code is 1 when a test fails.
