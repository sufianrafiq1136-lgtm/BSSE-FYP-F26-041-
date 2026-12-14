using System.Diagnostics;

namespace SmartPoultry.Tests;

internal sealed class LocalTestHost : IAsyncDisposable
{
    private readonly Process process;
    private LocalTestHost(Process process, Uri address) { this.process = process; Address = address; }
    public Uri Address { get; }

    public static async Task<LocalTestHost> StartAsync(string project, IDictionary<string,string> settings)
    {
        var root = new DirectoryInfo(AppContext.BaseDirectory);
        while (root != null && !File.Exists(Path.Combine(root.FullName,"SmartPoultry.sln"))) root = root.Parent;
        if (root == null) throw new DirectoryNotFoundException("Cannot locate SmartPoultry.sln.");
        var dir = Path.Combine(root.FullName, project);
        var projectName = Path.GetFileName(dir);
        var configuration = new DirectoryInfo(AppContext.BaseDirectory).Parent!.Name;
        var dll = Path.Combine(dir, "bin", configuration, "net10.0", projectName + ".dll");
        var info = new ProcessStartInfo(Environment.GetEnvironmentVariable("SMARTPOULTRY_TEST_DOTNET") ?? "dotnet") { WorkingDirectory = dir, UseShellExecute = false,
            RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true };
        info.ArgumentList.Add(dll);
        info.ArgumentList.Add("--urls");
        info.ArgumentList.Add("http://127.0.0.1:0");
        info.Environment["DOTNET_ENVIRONMENT"] = "Testing";
        info.Environment["ASPNETCORE_ENVIRONMENT"] = "Testing";
        info.Environment["Logging__LogLevel__Microsoft.Hosting.Lifetime"] = "Information";
        info.Environment["Logging__LogLevel__Default"] = "Warning";
        foreach(var (key,value) in settings) info.Environment[key] = value;
        var listening = new TaskCompletionSource<Uri>(TaskCreationOptions.RunContinuationsAsynchronously);
        var child = new Process { StartInfo = info, EnableRaisingEvents = true };
        child.OutputDataReceived += (_,e) => {
            const string prefix = "Now listening on: ";
            var line = e.Data?.Trim();
            if (line?.StartsWith(prefix,StringComparison.Ordinal) == true)
                listening.TrySetResult(new Uri(line[prefix.Length..]));
        };
        child.Exited += (_,_) => listening.TrySetException(new InvalidOperationException("Test host exited before listening."));
        try
        {
            child.Start();
            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
            return new(child, await listening.Task.WaitAsync(TimeSpan.FromSeconds(45)));
        }
        catch
        {
            if (!child.HasExited) child.Kill(true);
            child.Dispose();
            throw;
        }
    }

    public async ValueTask DisposeAsync()
    {
        if (!process.HasExited) process.Kill(true);
        await process.WaitForExitAsync();
        process.Dispose();
    }
}
