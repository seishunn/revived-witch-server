using System;
using System.Diagnostics;
using System.IO;
using System.Text;

internal static class ServerLauncher
{
    private static int Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;
        Console.Title = "Revived Witch Server";
        bool interactive = !Console.IsInputRedirected && Array.IndexOf(args, "--no-pause") < 0;

        try
        {
            string root = AppDomain.CurrentDomain.BaseDirectory;
            string node = Path.Combine(root, "runtime", "node.exe");
            string app = Path.Combine(root, "app");
            if (!File.Exists(node) || !File.Exists(Path.Combine(app, "start-server.cjs")))
                throw new FileNotFoundException("Распакуйте весь архив в одну папку и запустите Start Server.exe оттуда.");

            var start = new ProcessStartInfo(node, "start-server.cjs");
            start.WorkingDirectory = app;
            start.UseShellExecute = false;
            start.EnvironmentVariables.Remove("NODE_OPTIONS");
            start.EnvironmentVariables.Remove("NODE_PATH");
            start.EnvironmentVariables.Remove("TS_NODE_PROJECT");

            // Node shares this console and saves player data when it receives Ctrl+C.
            Console.CancelKeyPress += delegate(object sender, ConsoleCancelEventArgs e) { e.Cancel = true; };
            using (Process server = Process.Start(start))
            {
                server.WaitForExit();
                if (server.ExitCode != 0 && interactive) Pause();
                return server.ExitCode;
            }
        }
        catch (Exception e)
        {
            Console.Error.WriteLine(e.Message);
            if (interactive) Pause();
            return 1;
        }
    }

    private static void Pause()
    {
        Console.WriteLine("Нажмите Enter, чтобы закрыть окно.");
        Console.ReadLine();
    }
}
