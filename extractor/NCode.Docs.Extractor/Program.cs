// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace NCode.Docs.Extractor;

/// <summary>
/// Writes the reference model of a library's public API, or says everything that stops it (ADR-1038).
/// </summary>
internal static class Program
{
    private const string Usage =
        "Usage: NCode.Docs.Extractor --root <repository root> --output <file> --project <project file> [--project <project file> ...]";

    public static readonly JsonSerializerOptions Json = new()
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        // The model is a file, never part of a page, so it holds "<" and "é" as they are.
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    public static Task<int> Main(string[] args) => RunAsync(args, Console.Error, CancellationToken.None);

    /// <summary>
    /// Runs the extractor: 0 when it wrote the model, 1 when the library stops it, 2 for wrong arguments.
    /// </summary>
    public static async Task<int> RunAsync(string[] args, TextWriter error, CancellationToken cancellationToken)
    {
        string? root = null;
        string? output = null;
        List<string> projects = [];
        for (var index = 0; index < args.Length; index += 2)
        {
            var value = args.ElementAtOrDefault(index + 1);
            switch (args[index])
            {
                case "--root" when value is not null:
                    root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(value));
                    break;
                case "--output" when value is not null:
                    output = Path.GetFullPath(value);
                    break;
                case "--project" when value is not null:
                    projects.Add(value);
                    break;
                default:
                    await error.WriteLineAsync(Usage);
                    return 2;
            }
        }

        if (root is null || output is null || projects.Count == 0)
        {
            await error.WriteLineAsync(Usage);
            return 2;
        }

        var problems = new Problems(root);
        var model = await new Library(root, problems).ReadAsync(projects, cancellationToken);
        if (problems.Any)
        {
            await error.WriteLineAsync("The library's API reference cannot be written:");
            foreach (var line in problems.Lines())
            {
                await error.WriteLineAsync($"  {line}");
            }

            return 1;
        }

        Directory.CreateDirectory(Path.GetDirectoryName(output) ?? root);
        var text = JsonSerializer.Serialize(model, Json) + "\n";
        var utf8 = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);
        await File.WriteAllTextAsync(output, text, utf8, cancellationToken);
        return 0;
    }
}
