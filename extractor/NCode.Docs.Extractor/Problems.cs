// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Globalization;
using Microsoft.CodeAnalysis;

namespace NCode.Docs.Extractor;

/// <summary>
/// What stops the extractor (ADR-1043). Each problem names its file from the repository's root with forward slashes,
/// as its author knows it, and its line. They are kept until the end, so one run shows all of them.
/// </summary>
internal sealed class Problems(string root)
{
    private HashSet<(string File, int Line, string Message)> Found { get; } = [];

    public bool Any => Found.Count > 0;

    /// <summary>
    /// A file's path from the repository's root with forward slashes, or whole when it is outside it.
    /// </summary>
    public string PathOf(string file)
    {
        var relative = Path.GetRelativePath(root, file).Replace('\\', '/');
        return IsInside(file) ? relative : file.Replace('\\', '/');
    }

    /// <summary>Whether a file is in the repository.</summary>
    public bool IsInside(string file)
    {
        var relative = Path.GetRelativePath(root, file).Replace('\\', '/');
        return relative != ".."
            && !relative.StartsWith("../", StringComparison.Ordinal)
            && !Path.IsPathRooted(relative);
    }

    public void Add(string file, string message, int line = 0) => Found.Add((PathOf(file), line, message));

    public void Add(Location location, string message)
    {
        var span = location.GetLineSpan();
        Add(span.Path, message, span.StartLinePosition.Line + 1);
    }

    /// <summary>One line for each problem, by file and line.</summary>
    public IEnumerable<string> Lines() =>
        Found
            .OrderBy(problem => problem.File, StringComparer.Ordinal)
            .ThenBy(problem => problem.Line)
            .ThenBy(problem => problem.Message, StringComparer.Ordinal)
            .Select(problem =>
                problem.Line == 0
                    ? $"{problem.File}: {problem.Message}"
                    : string.Create(CultureInfo.InvariantCulture, $"{problem.File}:{problem.Line}: {problem.Message}")
            );
}
