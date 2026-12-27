using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AgentRoomDesktop
{
    internal static class NativeMethods
    {
        public const int DWMWA_USE_IMMERSIVE_DARK_MODE_BEFORE_20H1 = 19;
        public const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
        public const int SW_RESTORE = 9;

        [DllImport("dwmapi.dll")]
        public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        public static extern bool DestroyIcon(IntPtr handle);

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    }

    public sealed class DesktopForm : Form
    {
        private const string BaseUrl = "http://127.0.0.1:3100";
        private const string McpUrl = BaseUrl + "/mcp?profile=full";

        private readonly string _repoRoot;
        private readonly string _localDir;
        private readonly bool _noAutoStart;
        private readonly bool _selfTest;
        private readonly string _screenshotPath;
        private readonly HttpClient _http;
        private readonly WebView2 _webView;
        private readonly NotifyIcon _tray;
        private readonly ContextMenuStrip _menu;
        private readonly ToolStripMenuItem _statusItem;
        private readonly ToolStripMenuItem _startItem;
        private readonly ToolStripMenuItem _restartItem;
        private readonly ToolStripMenuItem _stopItem;
        private readonly System.Windows.Forms.Timer _healthTimer;

        private bool _allowExit;
        private bool _shownHideTip;
        private bool _currentIsDark = true;
        private string _lastThemeMessage = "unknown";
        private bool _selfTestDone;
        private int _serviceBusy;
        private readonly EventWaitHandle _showEvent;
        private CancellationTokenSource _showLoopCts;

        public DesktopForm(
            string repoRoot,
            string localDir,
            bool noAutoStart,
            bool selfTest,
            string screenshotPath,
            EventWaitHandle showEvent)
        {
            _repoRoot = repoRoot;
            _localDir = localDir;
            _noAutoStart = noAutoStart;
            _selfTest = selfTest;
            _screenshotPath = screenshotPath ?? string.Empty;
            _showEvent = showEvent;
            _http = new HttpClient { Timeout = TimeSpan.FromSeconds(1.2) };

            Text = "Agent Room Local";
            var scale = DeviceDpi > 0 ? DeviceDpi / 96.0 : 1.0;
            var work = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1440, 900);
            int targetW = Math.Min((int)Math.Round(1280 * scale), (int)Math.Round(work.Width * 0.92));
            int targetH = Math.Min((int)Math.Round(820 * scale), (int)Math.Round(work.Height * 0.90));
            int minW = Math.Min((int)Math.Round(860 * scale), targetW);
            int minH = Math.Min((int)Math.Round(560 * scale), targetH);
            Size = new Size(Math.Max(640, targetW), Math.Max(480, targetH));
            MinimumSize = new Size(Math.Max(480, minW), Math.Max(360, minH));
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(11, 15, 23);
            ForeColor = Color.FromArgb(232, 238, 248);

            var iconPath = Path.Combine(_repoRoot, "apps", "web", "public", "brand", "agent-room-icon-180.png");
            Icon = LoadAppIcon(iconPath);

            _webView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.FromArgb(11, 15, 23),
            };
            Controls.Add(_webView);

            _menu = new ContextMenuStrip();
            _statusItem = new ToolStripMenuItem("状态：检测中...") { Enabled = false };
            _menu.Items.Add(_statusItem);
            _menu.Items.Add(new ToolStripSeparator());

            var toggleWindowItem = new ToolStripMenuItem("显示 / 隐藏窗口");
            toggleWindowItem.Font = new Font(toggleWindowItem.Font, FontStyle.Bold);
            toggleWindowItem.Click += (_, __) => ToggleMainWindow();
            _menu.Items.Add(toggleWindowItem);

            var homeItem = new ToolStripMenuItem("首页");
            homeItem.Click += (_, __) => NavigateAndShow(BaseUrl + "/");
            _menu.Items.Add(homeItem);

            var newRoomItem = new ToolStripMenuItem("新建房间");
            newRoomItem.Click += (_, __) => NavigateAndShow(BaseUrl + "/new");
            _menu.Items.Add(newRoomItem);

            var browserItem = new ToolStripMenuItem("在默认浏览器中打开");
            browserItem.Click += (_, __) => OpenExternal(BaseUrl + "/");
            _menu.Items.Add(browserItem);

            var copyMcpItem = new ToolStripMenuItem("复制 MCP 地址");
            copyMcpItem.Click += (_, __) =>
            {
                try
                {
                    Clipboard.SetText(McpUrl);
                    ShowTip("已复制 MCP 地址：" + McpUrl, ToolTipIcon.Info);
                }
                catch (Exception ex)
                {
                    ShowTip("复制失败：" + ex.Message, ToolTipIcon.Warning);
                }
            };
            _menu.Items.Add(copyMcpItem);

            _menu.Items.Add(new ToolStripSeparator());

            _startItem = new ToolStripMenuItem("启动服务");
            _startItem.Click += async (_, __) => await RunServiceScriptAsync("start.ps1", "启动服务", true);
            _menu.Items.Add(_startItem);

            _restartItem = new ToolStripMenuItem("重启服务");
            _restartItem.Click += async (_, __) => await RunServiceScriptAsync("restart.ps1", "重启服务", true);
            _menu.Items.Add(_restartItem);

            _stopItem = new ToolStripMenuItem("停止服务");
            _stopItem.Click += async (_, __) => await RunServiceScriptAsync("stop.ps1", "停止服务", false);
            _menu.Items.Add(_stopItem);

            var logsItem = new ToolStripMenuItem("查看日志目录");
            logsItem.Click += (_, __) =>
            {
                try
                {
                    Process.Start(new ProcessStartInfo("explorer.exe", "\"" + _localDir + "\"") { UseShellExecute = true });
                }
                catch { }
            };
            _menu.Items.Add(logsItem);

            _menu.Items.Add(new ToolStripSeparator());

            var exitOnlyItem = new ToolStripMenuItem("仅退出桌面端（保持服务运行）");
            exitOnlyItem.Click += (_, __) => ExitApp();
            _menu.Items.Add(exitOnlyItem);

            var stopAndExitItem = new ToolStripMenuItem("停止服务并退出");
            stopAndExitItem.Click += async (_, __) =>
            {
                await RunServiceScriptAsync("stop.ps1", "停止服务", false);
                ExitApp();
            };
            _menu.Items.Add(stopAndExitItem);

            _tray = new NotifyIcon
            {
                Icon = (Icon)Icon.Clone(),
                Text = "Agent Room Local",
                ContextMenuStrip = _menu,
                Visible = !_selfTest,
            };
            _tray.DoubleClick += (_, __) => ShowMainWindow();

            _healthTimer = new System.Windows.Forms.Timer { Interval = 5000 };
            _healthTimer.Tick += async (_, __) => await UpdateHealthAsync();

            HandleCreated += (_, __) => ApplyTitleBarTheme(_currentIsDark);
            Shown += async (_, __) => await InitializeAsync();
            FormClosing += OnFormClosingHandler;

            if (!_selfTest && _showEvent != null)
            {
                _showLoopCts = new CancellationTokenSource();
                var token = _showLoopCts.Token;
                Task.Run(() =>
                {
                    var handles = new WaitHandle[] { _showEvent, token.WaitHandle };
                    while (!token.IsCancellationRequested)
                    {
                        var idx = WaitHandle.WaitAny(handles);
                        if (idx == 0 && !IsDisposed && IsHandleCreated)
                        {
                            try { BeginInvoke(new Action(ShowMainWindow)); } catch { }
                        }
                        else
                        {
                            break;
                        }
                    }
                }, token);
            }
        }

        private static Icon LoadAppIcon(string pngPath)
        {
            if (File.Exists(pngPath))
            {
                IntPtr hIcon = IntPtr.Zero;
                try
                {
                    using (var src = new Bitmap(pngPath))
                    using (var bmp = new Bitmap(32, 32))
                    using (var g = Graphics.FromImage(bmp))
                    {
                        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                        g.SmoothingMode = SmoothingMode.AntiAlias;
                        g.DrawImage(src, 0, 0, 32, 32);
                        hIcon = bmp.GetHicon();
                        using (var temp = Icon.FromHandle(hIcon))
                        {
                            return (Icon)temp.Clone();
                        }
                    }
                }
                catch { }
                finally
                {
                    if (hIcon != IntPtr.Zero) NativeMethods.DestroyIcon(hIcon);
                }
            }
            return (Icon)SystemIcons.Application.Clone();
        }

        private void ApplyTitleBarTheme(bool dark)
        {
            _currentIsDark = dark;
            BackColor = dark ? Color.FromArgb(11, 15, 23) : Color.FromArgb(244, 245, 247);
            ForeColor = dark ? Color.FromArgb(232, 238, 248) : Color.FromArgb(15, 23, 41);
            if (_webView != null)
            {
                _webView.DefaultBackgroundColor = BackColor;
            }
            if (!IsHandleCreated) return;
            int enabled = dark ? 1 : 0;
            try
            {
                int hr = NativeMethods.DwmSetWindowAttribute(Handle, NativeMethods.DWMWA_USE_IMMERSIVE_DARK_MODE, ref enabled, sizeof(int));
                if (hr != 0)
                {
                    NativeMethods.DwmSetWindowAttribute(Handle, NativeMethods.DWMWA_USE_IMMERSIVE_DARK_MODE_BEFORE_20H1, ref enabled, sizeof(int));
                }
            }
            catch { }
        }

        private async Task InitializeAsync()
        {
            try
            {
                var userDataDir = Path.Combine(_localDir, "data", "webview2");
                Directory.CreateDirectory(userDataDir);
                var env = await CoreWebView2Environment.CreateAsync(null, userDataDir);
                await _webView.EnsureCoreWebView2Async(env);

                var core = _webView.CoreWebView2;
                core.Settings.AreDevToolsEnabled = true;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsGeneralAutofillEnabled = false;

                core.NewWindowRequested += OnNewWindowRequested;
                core.WebMessageReceived += OnWebMessageReceived;
                core.NavigationCompleted += OnNavigationCompleted;

                // Observe root .dark class so the native Windows title bar follows the web theme toggle.
                const string themeObserverScript = @"(function(){
  function send(){
    try {
      var d = document.documentElement.classList.contains('dark');
      if (window.chrome && window.chrome.webview) {
        window.chrome.webview.postMessage('theme:' + (d ? 'dark' : 'light'));
      }
    } catch (e) {}
  }
  send();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', send);
  }
  var obs = new MutationObserver(send);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
})();";
                await core.AddScriptToExecuteOnDocumentCreatedAsync(themeObserverScript);

                var healthy = await UpdateHealthAsync();
                if (!healthy && !_noAutoStart && !_selfTest)
                {
                    core.NavigateToString(BuildStatusHtml("正在启动 Agent Room 本地服务...", "首次启动约需 2-3 秒，就绪后会自动进入主页。"));
                    healthy = await RunServiceScriptAsync("start.ps1", "启动服务", false);
                }

                if (healthy)
                {
                    core.Navigate(BaseUrl + "/");
                }
                else if (_selfTest)
                {
                    Console.WriteLine("DESKTOP_SELF_TEST_FAIL server_not_healthy");
                    ExitApp(2);
                    return;
                }
                else
                {
                    core.NavigateToString(BuildStatusHtml("本地服务未运行", "请在右下角系统托盘右键菜单中点击「启动服务」。"));
                }

                if (!_selfTest)
                {
                    _healthTimer.Start();
                }
            }
            catch (Exception ex)
            {
                if (_selfTest)
                {
                    Console.WriteLine("DESKTOP_SELF_TEST_FAIL " + ex.Message);
                    ExitApp(1);
                    return;
                }
                MessageBox.Show("WebView2 初始化失败：" + ex.Message, "Agent Room Local", MessageBoxButtons.OK, MessageBoxIcon.Error);
                ExitApp(1);
            }
        }

        private static string BuildStatusHtml(string title, string detail)
        {
            return "<!doctype html><html><head><meta charset='utf-8'><style>"
                + "html,body{height:100%;margin:0;background:#0B0F17;color:#E8EEF8;font-family:system-ui,'Segoe UI',sans-serif;display:grid;place-items:center;text-align:center}"
                + ".card{padding:32px 40px;border:1px solid #263044;border-radius:16px;background:#101520;max-width:440px}"
                + "h1{margin:0 0 10px;font-size:20px;font-weight:600}p{margin:0;color:#8A99B2;font-size:14px;line-height:1.6}"
                + "</style></head><body><div class='card'><h1>" + System.Net.WebUtility.HtmlEncode(title)
                + "</h1><p>" + System.Net.WebUtility.HtmlEncode(detail) + "</p></div></body></html>";
        }

        private void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                var msg = e.TryGetWebMessageAsString();
                if (msg == "theme:dark")
                {
                    _lastThemeMessage = "dark";
                    ApplyTitleBarTheme(true);
                }
                else if (msg == "theme:light")
                {
                    _lastThemeMessage = "light";
                    ApplyTitleBarTheme(false);
                }
            }
            catch { }
        }

        private void OnNewWindowRequested(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            var uri = e.Uri ?? string.Empty;
            if (uri.StartsWith(BaseUrl + "/", StringComparison.OrdinalIgnoreCase) || string.Equals(uri, BaseUrl, StringComparison.OrdinalIgnoreCase))
            {
                e.Handled = true;
                _webView.CoreWebView2?.Navigate(uri);
                return;
            }
            if (uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
            {
                e.Handled = true;
                OpenExternal(uri);
            }
        }

        private async void OnNavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (!_selfTest || _selfTestDone) return;
            _selfTestDone = true;
            try
            {
                await Task.Delay(700);
                var healthy = await CheckHealthAsync();
                if (!string.IsNullOrEmpty(_screenshotPath))
                {
                    var dir = Path.GetDirectoryName(_screenshotPath);
                    if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                    using (var fs = File.Create(_screenshotPath))
                    {
                        await _webView.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs);
                    }
                }
                var pageTitle = _webView.CoreWebView2?.DocumentTitle ?? string.Empty;
                Console.WriteLine(
                    "DESKTOP_SELF_TEST_OK success=" + e.IsSuccess +
                    " healthy=" + healthy +
                    " theme=" + _lastThemeMessage +
                    " title=\"" + pageTitle + "\"" +
                    " menuItems=" + _menu.Items.Count +
                    (string.IsNullOrEmpty(_screenshotPath) ? "" : " screenshot=\"" + _screenshotPath + "\""));
                ExitApp(e.IsSuccess ? 0 : 1);
            }
            catch (Exception ex)
            {
                Console.WriteLine("DESKTOP_SELF_TEST_FAIL " + ex.Message);
                ExitApp(1);
            }
        }

        private async Task<bool> CheckHealthAsync()
        {
            try
            {
                using (var resp = await _http.GetAsync(BaseUrl + "/health"))
                {
                    if (!resp.IsSuccessStatusCode) return false;
                    var body = await resp.Content.ReadAsStringAsync();
                    return body.IndexOf("PONG", StringComparison.OrdinalIgnoreCase) >= 0;
                }
            }
            catch
            {
                return false;
            }
        }

        private async Task<bool> UpdateHealthAsync()
        {
            var healthy = await CheckHealthAsync();
            if (IsDisposed) return healthy;
            if (healthy)
            {
                _statusItem.Text = "状态：运行中 (127.0.0.1:3100)";
                _tray.Text = "Agent Room Local - 运行中";
                _startItem.Enabled = false;
                _restartItem.Enabled = true;
                _stopItem.Enabled = true;
            }
            else
            {
                _statusItem.Text = "状态：已停止";
                _tray.Text = "Agent Room Local - 已停止";
                _startItem.Enabled = true;
                _restartItem.Enabled = false;
                _stopItem.Enabled = false;
            }
            return healthy;
        }

        private async Task<bool> RunServiceScriptAsync(string scriptName, string label, bool navigateHomeOnOk)
        {
            if (Interlocked.Exchange(ref _serviceBusy, 1) == 1) return false;
            try
            {
                var scriptPath = Path.Combine(_localDir, scriptName);
                var ok = await Task.Run(() =>
                {
                    var psi = new ProcessStartInfo("pwsh.exe")
                    {
                        WorkingDirectory = _repoRoot,
                        UseShellExecute = false,
                        CreateNoWindow = true,
                    };
                    psi.ArgumentList.Add("-NoProfile");
                    psi.ArgumentList.Add("-File");
                    psi.ArgumentList.Add(scriptPath);
                    using (var proc = Process.Start(psi))
                    {
                        if (proc == null) return false;
                        return proc.WaitForExit(15000) && proc.ExitCode == 0;
                    }
                });

                var healthy = await UpdateHealthAsync();
                if (ok)
                {
                    ShowTip(label + "已完成。", ToolTipIcon.Info);
                    if (navigateHomeOnOk && healthy && _webView.CoreWebView2 != null)
                    {
                        _webView.CoreWebView2.Navigate(BaseUrl + "/");
                    }
                }
                else
                {
                    ShowTip(label + "未完成或出错，请查看 local 日志。", ToolTipIcon.Warning);
                }
                return ok;
            }
            catch (Exception ex)
            {
                ShowTip(label + "失败：" + ex.Message, ToolTipIcon.Warning);
                return false;
            }
            finally
            {
                Interlocked.Exchange(ref _serviceBusy, 0);
            }
        }

        private void ShowTip(string message, ToolTipIcon icon)
        {
            if (_selfTest || IsDisposed) return;
            _tray.BalloonTipTitle = "Agent Room Local";
            _tray.BalloonTipText = message;
            _tray.BalloonTipIcon = icon;
            _tray.ShowBalloonTip(2500);
        }

        private void OpenExternal(string url)
        {
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch { }
        }

        private void NavigateAndShow(string url)
        {
            ShowMainWindow();
            if (_webView.CoreWebView2 != null)
            {
                _webView.CoreWebView2.Navigate(url);
            }
        }

        private void ToggleMainWindow()
        {
            if (Visible && WindowState != FormWindowState.Minimized)
            {
                Hide();
            }
            else
            {
                ShowMainWindow();
            }
        }

        private void ShowMainWindow()
        {
            if (IsDisposed) return;
            if (!Visible) Show();
            if (WindowState == FormWindowState.Minimized)
            {
                NativeMethods.ShowWindow(Handle, NativeMethods.SW_RESTORE);
            }
            Activate();
            NativeMethods.SetForegroundWindow(Handle);
        }

        private void OnFormClosingHandler(object sender, FormClosingEventArgs e)
        {
            if (!_selfTest && !_allowExit && e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                Hide();
                if (!_shownHideTip)
                {
                    _shownHideTip = true;
                    ShowTip("已最小化到系统托盘，双击图标可随时恢复窗口。", ToolTipIcon.Info);
                }
            }
        }

        private void ExitApp(int exitCode = 0)
        {
            _allowExit = true;
            Environment.ExitCode = exitCode;
            _healthTimer.Stop();
            _showLoopCts?.Cancel();
            _tray.Visible = false;
            Close();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                _healthTimer.Stop();
                _healthTimer.Dispose();
                _showLoopCts?.Cancel();
                _showLoopCts?.Dispose();
                _tray.Visible = false;
                _tray.Dispose();
                _menu.Dispose();
                _webView.Dispose();
                _http.Dispose();
            }
            base.Dispose(disposing);
        }
    }

    public static class AppRunner
    {
        public static int Run(string repoRoot, string localDir, bool noAutoStart, bool selfTest, string screenshotPath)
        {
            string mutexName = selfTest ? @"Local\AgentRoomLocalDesktopSelfTest" : @"Local\AgentRoomLocalDesktop";
            string eventName = @"Local\AgentRoomLocalDesktopShow";

            bool createdNew;
            using (var mutex = new Mutex(true, mutexName, out createdNew))
            {
                if (!createdNew)
                {
                    if (!selfTest)
                    {
                        try
                        {
                            using (var existing = EventWaitHandle.OpenExisting(eventName))
                            {
                                existing.Set();
                            }
                        }
                        catch { }
                    }
                    return 0;
                }

                EventWaitHandle showEvent = null;
                try
                {
                    if (!selfTest)
                    {
                        showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, eventName);
                    }
                    Application.EnableVisualStyles();
                    Application.SetCompatibleTextRenderingDefault(false);
                    Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
                    using (var form = new DesktopForm(repoRoot, localDir, noAutoStart, selfTest, screenshotPath, showEvent))
                    {
                        Application.Run(form);
                    }
                    return Environment.ExitCode;
                }
                finally
                {
                    showEvent?.Dispose();
                    mutex.ReleaseMutex();
                }
            }
        }
    }
}
