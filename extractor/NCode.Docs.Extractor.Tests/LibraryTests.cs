// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Security;
using System.Text;
using System.Text.Json;
using System.Xml.Linq;

namespace NCode.Docs.Extractor.Tests;

/// <summary>The extractor loads a library's own projects, and says what stops it.</summary>
public sealed class LibraryTests : IDisposable
{
    private const string Source = "namespace N;\n/// <summary>x</summary>\npublic class A;\n";

    /// <summary>
    /// A cmd command that writes to a file, again and again, and never ends.
    /// </summary>
    private const string WindowsStall = "for /l %%i in (0,0,1) do @(echo x>>alive & ping -n 2 127.0.0.1 >nul)";

    /// <summary>
    /// An sh command that writes to a file, again and again, and never ends.
    /// </summary>
    private const string ShellStall = "while :; do echo x >> alive; sleep 0.1; done";

    /// <summary>
    /// The never-ending command of the platform the tests run on.
    /// </summary>
    private static readonly string PlatformStall = OperatingSystem.IsWindows() ? WindowsStall : ShellStall;

    /// <summary>
    /// A project whose restore runs the command, and so never ends.
    /// </summary>
    private static string StalledProject(string stall)
    {
        var command = SecurityElement.Escape(stall);
        return $"""
            <Project Sdk="Microsoft.NET.Sdk">
              <PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup>
              <Target Name="Stall" BeforeTargets="Restore">
                <Exec Command="{command}" />
              </Target>
            </Project>
            """;
    }

    private static readonly string[] Projects = ["--project", "src/L/L.csproj"];

    private readonly string root = Directory.CreateTempSubdirectory("extractor-").FullName;

    [Fact]
    public async Task Model_HoldsTheNewestFrameworksApi()
    {
        Write(
            "L.csproj",
            """
            <Project Sdk="Microsoft.NET.Sdk">
              <PropertyGroup>
                <TargetFrameworks>net9.0;net10.0</TargetFrameworks>
                <PackageId>N.Package</PackageId>
              </PropertyGroup>
            </Project>
            """
        );
        Write("A.cs", Source + "#if NET10_0_OR_GREATER\n/// <summary>x</summary>\npublic class B;\n#endif\n");
        Write("PublicAPI.Shipped.txt", "#nullable enable\nN.A\nN.B\n");

        var (exitCode, error) = await RunAsync(Projects);

        Assert.Equal((0, ""), (exitCode, error));
        var model = JsonElement.Parse(
            await File.ReadAllTextAsync(Output, Encoding.UTF8, TestContext.Current.CancellationToken)
        );
        var package = model.GetProperty("packages")[0];
        Assert.Equal(2, model.GetProperty("version").GetInt32());
        Assert.Equal("N.Package", package.GetProperty("name").GetString());
        Assert.Equal("src/L/L.csproj", package.GetProperty("project").GetString());
        Assert.Equal(
            ["A", "B"],
            package
                .GetProperty("namespaces")[0]
                .GetProperty("types")
                .EnumerateArray()
                .Select(type => type.GetProperty("name").GetString())
        );
    }

    [Fact]
    public async Task Inheritdoc_TakesTheDocumentationOfDotnetAndOfAnotherProject()
    {
        Write(
            "L.csproj",
            """
            <Project Sdk="Microsoft.NET.Sdk">
              <PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup>
              <ItemGroup><ProjectReference Include="../M/M.csproj" /></ItemGroup>
            </Project>
            """
        );
        Write(
            "A.cs",
            """
            namespace N;
            /// <summary>x</summary>
            public class A : B, System.IDisposable
            {
                /// <inheritdoc/>
                public override void Run() { }
                /// <inheritdoc/>
                public void Dispose() { }
                /// <inheritdoc/>
                public override string ToString() => "";
            }
            """
        );
        Write("PublicAPI.Shipped.txt", "N.A\n");
        Write(
            "../M/M.csproj",
            """
            <Project Sdk="Microsoft.NET.Sdk">
              <PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup>
            </Project>
            """
        );
        Write(
            "../M/B.cs",
            """
            namespace N;
            /// <summary>x</summary>
            public class B
            {
                /// <summary>Runs in another project.</summary>
                public virtual void Run() { }
            }
            """
        );

        var (exitCode, error) = await RunAsync(Projects);

        Assert.Equal((0, ""), (exitCode, error));
        var model = await File.ReadAllTextAsync(Output, Encoding.UTF8, TestContext.Current.CancellationToken);
        Assert.Contains("Runs in another project.", model, StringComparison.Ordinal);
        Assert.Contains("releasing, or resetting unmanaged resources.", model, StringComparison.Ordinal);
        Assert.Contains("A string that represents the current object.", model, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("<Project Sdk=\"Microsoft.NET.Sdk\" />", "src/L/L.csproj: dotnet restore failed:")]
    [InlineData(
        "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup><ItemGroup><ProjectReference Include=\"Gone.csproj\" /></ItemGroup></Project>",
        "src/L/L.csproj: the project doesn't load: "
    )]
    [InlineData(
        "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup></Project>",
        "src/L/A.cs:4: CS0246: "
    )]
    public async Task ProjectThatDoesNotLoadOrCompile_StopsTheExtractor(string project, string problem)
    {
        Write("L.csproj", project);
        Write("A.cs", Source + "public class B : Gone;\n");
        Write("PublicAPI.Shipped.txt", "N.A\n");

        var (exitCode, error) = await RunAsync(Projects);

        Assert.Equal(1, exitCode);
        Assert.Contains(
            $"The library's API reference cannot be written:{Environment.NewLine}  {problem}",
            error,
            StringComparison.Ordinal
        );
        Assert.False(File.Exists(Output));
    }

    [Fact]
    public async Task ProjectInAnotherLanguage_StopsTheExtractor()
    {
        Write(
            "L.vbproj",
            """
            <Project Sdk="Microsoft.NET.Sdk">
              <PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup>
            </Project>
            """
        );

        var (exitCode, error) = await RunAsync(["--project", "src/L/L.vbproj"]);

        Assert.Equal(1, exitCode);
        Assert.Contains("src/L/L.vbproj: the project doesn't load as a C# project", error, StringComparison.Ordinal);
        Assert.False(File.Exists(Output));
    }

    [Theory]
    [InlineData(WindowsStall)]
    [InlineData(ShellStall)]
    public void StalledProject_IsWellFormedXmlForEveryPlatformsCommand(string stall)
    {
        // CI runs on Linux alone, so it reads the project of Windows' command too.
        var xml = StalledProject(stall);
        var project = XDocument.Parse(xml);

        var actual = project.Descendants("Exec").Single().Attribute("Command")?.Value;
        Assert.Equal(stall, actual);
    }

    [Fact]
    public async Task CommandOverItsLimit_IsAProblemThatNamesTheProjectAndTheCommand()
    {
        var project = StalledProject(PlatformStall);
        Write("L.csproj", project);
        var problems = new Problems(root);
        var library = new Library(root, problems) { CommandLimit = TimeSpan.FromSeconds(1) };

        var model = await library.ReadAsync(["src/L/L.csproj"], TestContext.Current.CancellationToken);

        Assert.Empty(model.Packages);
        Assert.Equal(["src/L/L.csproj: dotnet restore took longer than 00:00:01"], problems.Lines());
    }

    [Fact]
    public async Task CancelledCommand_EndsWithEveryProcessItStarted()
    {
        var project = StalledProject(PlatformStall);
        Write("L.csproj", project);
        var alive = new FileInfo(Path.Combine(root, "src", "L", "alive"));
        var problems = new Problems(root);
        using var cancellation = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);

        var reading = new Library(root, problems).ReadAsync(["src/L/L.csproj"], cancellation.Token);
        while (!File.Exists(alive.FullName) && !reading.IsCompleted)
        {
            await Task.Delay(100, TestContext.Current.CancellationToken);
        }

        await cancellation.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => reading);

        // A process that outlived the command would write again in this time.
        alive.Refresh();
        var length = alive.Length;
        await Task.Delay(TimeSpan.FromSeconds(3), TestContext.Current.CancellationToken);
        alive.Refresh();
        Assert.Equal(length, alive.Length);
        Assert.False(problems.Any);
    }

    [Theory]
    [InlineData("src/L/L.csproj", "src/L/L.csproj")]
    [InlineData("../L.csproj", "/L.csproj")]
    public async Task ProjectOutsideTheRepository_StopsTheExtractor(string project, string path)
    {
        var (exitCode, error) = await RunAsync(["--project", project]);

        Assert.Equal(1, exitCode);
        Assert.Contains($"{path}: no such project in the repository", error, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData]
    [InlineData("--project")]
    [InlineData("--verbose", "yes")]
    public async Task WrongArguments_PrintTheUsage(params string[] args)
    {
        var (exitCode, error) = await RunAsync(args);

        Assert.Equal(2, exitCode);
        Assert.StartsWith("Usage: ", error, StringComparison.Ordinal);
    }

    public void Dispose() => Directory.Delete(root, recursive: true);

    private string Output => Path.Combine(root, "out", "model.json");

    private void Write(string name, string text)
    {
        var path = Path.GetFullPath(Path.Combine(root, "src", "L", name));
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, text);
    }

    private async Task<(int ExitCode, string Error)> RunAsync(string[] args)
    {
        await using var error = new StringWriter();
        var exitCode = await Program.RunAsync(
            ["--root", root, "--output", Output, .. args],
            error,
            TestContext.Current.CancellationToken
        );
        return (exitCode, error.ToString());
    }
}
