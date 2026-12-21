// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Text.Json;

namespace NCode.Docs.Extractor.Tests;

/// <summary>The extractor loads a library's own projects, and says what stops it.</summary>
public sealed class LibraryTests : IDisposable
{
    private const string Source = "namespace N;\n/// <summary>x</summary>\npublic class A;\n";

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
        using var model = JsonDocument.Parse(
            await File.ReadAllTextAsync(Output, TestContext.Current.CancellationToken)
        );
        var package = model.RootElement.GetProperty("packages")[0];
        Assert.Equal(1, model.RootElement.GetProperty("version").GetInt32());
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

    [Theory]
    [InlineData("<Project Sdk=\"Microsoft.NET.Sdk\" />", "src/L/L.csproj: dotnet restore failed:")]
    [InlineData(
        "<Project Sdk=\"Microsoft.NET.Sdk\"><PropertyGroup><TargetFramework>net10.0</TargetFramework></PropertyGroup><ItemGroup><ProjectReference Include=\"Gone.csproj\" /></ItemGroup></Project>",
        "src/L/L.csproj: "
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
        var folder = Path.Combine(root, "src", "L");
        Directory.CreateDirectory(folder);
        File.WriteAllText(Path.Combine(folder, name), text);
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
