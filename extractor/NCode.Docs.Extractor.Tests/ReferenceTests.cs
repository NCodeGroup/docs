// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Text.RegularExpressions;

namespace NCode.Docs.Extractor.Tests;

/// <summary>Each reference names an entry of the model, or a .NET type or member with a page.</summary>
public partial class ReferenceTests
{
    private const string Library = """
        /// <summary>A type.</summary>
        public class A
        {
            /// <summary>One.</summary>
            public void Run() { }

            /// <summary>Two.</summary>
            /// <param name="times">A number.</param>
            public void Run(int times) { }

            /// <summary>Three.</summary>
            public int Size;

            private void Hide() { }
        }

        /// <summary>Extensions.</summary>
        public static class E
        {
            extension(A a)
            {
                /// <summary>One.</summary>
                public void Stop() { }

                /// <summary>Two.</summary>
                public bool IsStopped => true;
            }

            extension<T>(T value)
            {
                /// <summary>Three.</summary>
                public void Print() { }
            }

            extension(A)
            {
                /// <summary>Four.</summary>
                public static A Make() => new();
            }

            extension(string text)
            {
                /// <summary>Five.</summary>
                public A Parse() => new();
            }
        }

        """;

    [Theory]
    [InlineData("A", "T:A", "A")]
    [InlineData("A.Run()", "M:A.Run", "A.Run()")]
    [InlineData("A.Run(int)", "M:A.Run(System.Int32)", "A.Run(int)")]
    [InlineData("M:A.Run(System.Int32)", "M:A.Run(System.Int32)", "A.Run(int)")]
    [InlineData("F:A.Size", "F:A.Size", "A.Size")]
    [InlineData("System.Text", "N:System.Text", "System.Text")]
    [InlineData("string.Length", "P:System.String.Length", "string.Length")]
    [InlineData(
        "T:Microsoft.Extensions.Logging.ILogger",
        "T:Microsoft.Extensions.Logging.ILogger",
        "Microsoft.Extensions.Logging.ILogger"
    )]
    [InlineData("E.extension(A).IsStopped", "P:E.<G>$.IsStopped", "E.extension(A).IsStopped")]
    [InlineData("E.extension(A).Stop", "M:E.<G>$.Stop", "E.extension(A).Stop()")]
    [InlineData("E.Stop(A)", "M:E.<G>$.Stop", "E.extension(A).Stop()")]
    [InlineData("E.Print", "M:E.<G>$`1.Print", "E.extension<T>(T).Print()")]
    public void Cref_NamesItsTarget(string cref, string id, string name)
    {
        using var sources = new Sources(Library + $"/// <summary><see cref=\"{cref}\"/></summary>\npublic class B;");

        var summary = sources.Read()["B"].Documentation.Summary;

        var paragraph = Assert.IsType<Paragraph>(Assert.Single(summary ?? []));
        var target = Assert.IsType<Reference>(Assert.Single(paragraph.Content)).Target;
        // The ID of an extension block holds a hash of its receiver.
        Assert.Equal((id, name), (Hash().Replace(target.Id, "$"), target.Name));
    }

    [Theory]
    [InlineData(
        "/// <summary>Uses <see cref=\"Gone\"/>.</summary>",
        "<see> names 'Gone', which is nothing the project has"
    )]
    [InlineData(
        "/// <summary>Uses <see cref=\"A.Gone(int)\"/>.</summary>",
        "<see> names 'A.Gone(int)', which is nothing the project has"
    )]
    [InlineData(
        "/// <summary>Uses <see cref=\"gone\"/>.</summary>",
        "<see> names 'gone', which is nothing the project has"
    )]
    [InlineData(
        "/// <summary>Uses <see cref=\"A.Run\"/>.</summary>",
        "<see> names 'A.Run', which is more than one member: write the parameters of the one it means"
    )]
    [InlineData(
        "/// <summary>Uses <see cref=\"A.Hide\"/>.</summary>",
        "<see> names 'A.Hide()', which is neither in the reference nor in Microsoft's map of the .NET documentation"
    )]
    [InlineData(
        "/// <summary>Uses <see cref=\"T:N.Gone\"/>.</summary>",
        "<see> names 'N.Gone', which is neither in the reference nor in Microsoft's map of the .NET documentation"
    )]
    [InlineData(
        "/// <summary>A class.</summary>\n/// <seealso cref=\"Gone\"/>",
        "<seealso> names 'Gone', which is nothing the project has",
        2
    )]
    [InlineData(
        "/// <summary>A class.</summary>\n/// <exception cref=\"Gone\">Always.</exception>",
        "<exception> names 'Gone', which is nothing the project has",
        2
    )]
    public void Cref_ThatNamesNothing_StopsTheExtractor(string comment, string problem, int line = 1)
    {
        using var sources = new Sources($"{comment}\npublic class B;", Library);

        Assert.Equal([$"File1.cs:{line}: {problem}"], sources.Fail());
    }

    [Fact]
    public void Type_ListsTheExtensionBlocksWhoseReceiverItIs()
    {
        using var sources = new Sources(Library);

        var types = sources.Read();

        var blocks = (types["E"].Extensions ?? []).Select(block => block.Id).ToList();
        Assert.Equal(4, blocks.Count);
        Assert.Equal([blocks[0], blocks[2]], types["A"].ExtendedBy);
        Assert.Null(types["E"].ExtendedBy);
    }

    [Fact]
    public void Links_GiveThePageOfEachDotnetTypeTheModelNames()
    {
        using var sources = new Sources(
            """
            /// <summary>A type of <see cref="System.Uri"/> and <see cref="B"/>.</summary>
            public class A
            {
                /// <summary>A method.</summary>
                /// <param name="items">Items.</param>
                public void Run(System.Collections.Generic.List<int> items) { }
            }

            /// <summary>A type.</summary>
            public class B;
            """
        );

        Assert.Equal(
            [
                new PageLink(
                    "T:System.Collections.Generic.List`1",
                    "https://learn.microsoft.com/dotnet/api/system.collections.generic.list-1"
                ),
                new PageLink("T:System.Uri", "https://learn.microsoft.com/dotnet/api/system.uri"),
            ],
            sources.Model().Links
        );
    }

    [GeneratedRegex(@"\$[0-9A-F]+")]
    private static partial Regex Hash();
}
