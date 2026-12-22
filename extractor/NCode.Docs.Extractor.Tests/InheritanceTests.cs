// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Docs.Extractor.Tests;

/// <summary>An <c>inheritdoc</c> tag takes the documentation of what its declaration overrides or names.</summary>
public class InheritanceTests
{
    private const string Library = """
        /// <summary>Finds.</summary>
        public interface IFinder<T>
        {
            /// <summary>Finds <paramref name="item"/> of <typeparamref name="T"/>.</summary>
            /// <param name="item">The item.</param>
            /// <returns>The place.</returns>
            /// <exception cref="System.ArgumentException">None.</exception>
            int Find(T item);
        }

        /// <summary>Has a size.</summary>
        public interface ISized
        {
            /// <summary>The size.</summary>
            /// <value>A number.</value>
            int Size { get; }

            /// <summary>Resized.</summary>
            event System.Action Resized;
        }

        /// <summary>A base of <typeparamref name="T"/>.</summary>
        /// <typeparam name="T">A type.</typeparam>
        /// <param name="size">The size.</param>
        /// <remarks>See <see cref="ISized"/>.</remarks>
        public abstract class Base<T>(int size)
        {
            /// <summary>Makes one.</summary>
            /// <param name="text">The text.</param>
            protected Base(string text) : this(text.Length) { }

            /// <summary>Maps a <typeparamref name="T"/> to a <typeparamref name="R"/>.</summary>
            /// <typeparam name="R">The result.</typeparam>
            /// <param name="value">The value.</param>
            public virtual void Map<R>(T value) { }

            /// <inheritdoc cref="ISized.Size"/>
            public virtual int Size => size;

            /// <inheritdoc cref="ISized.Resized"/>
            public virtual event System.Action? Resized;
        }

        /// <summary>A finder.</summary>
        public class Finder : IFinder<string>
        {
            /// <inheritdoc/>
            /// <remarks>Of a finder.</remarks>
            public virtual int Find(string text) => 0;
        }

        """;

    [Theory]
    [InlineData(
        "IFinder<string>",
        "/// <inheritdoc/>\npublic int Find(string text) => 1;",
        "Finds {text} of [string]. | text: The item. | returns: The place. | ArgumentException: None."
    )]
    [InlineData(
        "IFinder<K>",
        "/// <inheritdoc/>\npublic int Find(K item) => 1;",
        "Finds {item} of {K}. | item: The item. | returns: The place. | ArgumentException: None."
    )]
    [InlineData(
        "Finder",
        "/// <inheritdoc/>\npublic override int Find(string words) => 1;",
        "Finds {words} of [string]. | remarks: Of a finder. | words: The item. | returns: The place. | ArgumentException: None."
    )]
    [InlineData(
        "Finder",
        """
        /// <summary>Mine.</summary>
        /// <inheritdoc/>
        /// <param name="words">My words.</param>
        /// <exception cref="System.ArgumentException">Mine.</exception>
        /// <exception cref="System.FormatException">Mine.</exception>
        public override int Find(string words) => 1;
        """,
        "Mine. | remarks: Of a finder. | words: My words. | returns: The place. | ArgumentException: Mine. | FormatException: Mine."
    )]
    [InlineData(
        "Base<int>",
        "/// <inheritdoc/>\npublic C(string words) : base(words) { }",
        "Makes one. | words: The text."
    )]
    [InlineData(
        "Base<int>(1)",
        "/// <inheritdoc/>\npublic override void Map<Q>(int number) { }",
        "Maps a [int] to a {Q}. | <Q>: The result. | number: The value."
    )]
    [InlineData("Base<int>(1)", "/// <inheritdoc/>\npublic override int Size => 1;", "The size. | value: A number.")]
    [InlineData("Base<int>(1)", "/// <inheritdoc/>\npublic override event System.Action? Resized;", "Resized.")]
    [InlineData(
        "object",
        "/// <inheritdoc cref=\"IFinder{T}.Find(T)\"/>\npublic int Look(string item, int from) => 1;",
        "Finds {item} of [T]. | item: The item. | from:  | returns: The place. | ArgumentException: None."
    )]
    [InlineData(
        "object",
        "/// <returns>Mine.</returns>\n/// <inheritdoc cref=\"M:IFinder`1.Find(`0)\" path=\"/summary\"/>\npublic int Look(string text) => 1;",
        "Finds [item] of [T]. | text:  | returns: Mine."
    )]
    public void Member_TakesWhatItLacks(string bases, string member, string expected)
    {
        using var sources = new Sources(
            Library,
            $$"""
            /// <summary>A class.</summary>
            /// <typeparam name="K">A type.</typeparam>
            public class C<K> : {{(bases.EndsWith(')') ? bases[..^3] : bases)}}
            {
            {{(bases.EndsWith(')') ? "internal C() : base(1) { }" : "")}}
            {{member}}
            }
            """
        );

        var read = Assert.Single(sources.Read()["C"].Members ?? []);

        Assert.Equal(expected, Told(read));
    }

    [Theory]
    [InlineData(
        "class C(int size) : Base<string>(size);",
        "A base of [string]. | remarks: See ISized.",
        "size: The size."
    )]
    [InlineData(
        "class C<T>(int length) : Base<T>(length);",
        "A base of {T}. | remarks: See ISized. | <T>: A type.",
        "length: "
    )]
    [InlineData("interface C : ISized;", "Has a size.", null)]
    [InlineData("struct C : IFinder<int> { int IFinder<int>.Find(int item) => 1; }", "Finds.", null)]
    [InlineData("record C : IFinder<int> { int IFinder<int>.Find(int item) => 1; }", "Finds.", null)]
    [InlineData(
        "record C : Own.IEquatable<C>;\n/// <summary>Own.</summary>\npublic class Own\n{\n/// <summary>Is equal.</summary>\npublic interface IEquatable<T>;\n}",
        "Is equal.",
        null
    )]
    public void Type_TakesWhatItLacks(string declaration, string expected, string? parameter)
    {
        using var sources = new Sources(Library, $"/// <inheritdoc/>\npublic {declaration}");

        var type = sources.Read()["C"];

        Assert.Equal(expected, Told(type.Documentation, type.TypeParameters));
        // A primary constructor takes the summary and the parameters of its type.
        Assert.Equal(
            parameter,
            type.Members is [{ Parameters: [var size] }] ? $"{size.Name}: {TextOf(size.Documentation)}" : null
        );
    }

    [Theory]
    [InlineData(
        "/// <inheritdoc/>\npublic void Run() { }",
        "<inheritdoc> names nothing to inherit from: the declaration overrides and implements nothing"
    )]
    [InlineData(
        "/// <inheritdoc cref=\"Gone\"/>\npublic void Run() { }",
        "<inheritdoc> names 'Gone', which is nothing the project has"
    )]
    [InlineData(
        "/// <inheritdoc cref=\"Silent\"/>\npublic void Run() { }\ninternal void Silent() { }",
        "<inheritdoc> takes the documentation of 'C.Silent()', which has none"
    )]
    [InlineData(
        "/// <inheritdoc cref=\"Run\"/>\npublic void Run() { }",
        "<inheritdoc> takes the documentation of 'C.Run()', which has none"
    )]
    [InlineData(
        "/// <inheritdoc cref=\"Other\"/>\npublic void Run() { }\n/// <inheritdoc cref=\"Run\"/>\ninternal void Other() { }",
        "<inheritdoc> takes the documentation of 'C.Other()', which has none"
    )]
    [InlineData(
        "/// <inheritdoc cref=\"ISized\" path=\"/remarks\"/>\npublic void Run() { }",
        "<inheritdoc> has the path '/remarks', which selects nothing of the documentation of 'ISized'"
    )]
    [InlineData(
        "/// <inheritdoc cref=\"ISized\" path=\"/summary[\"/>\npublic void Run() { }",
        "<inheritdoc> has the path '/summary[', which is no XPath of tags: "
    )]
    [InlineData(
        "/// <inheritdoc cref=\"ISized\" path=\"/summary/text()\"/>\npublic void Run() { }",
        "<inheritdoc> has the path '/summary/text()', which is no XPath of tags: "
    )]
    [InlineData(
        "/// <inheritdoc cref=\"ISized\"/><inheritdoc cref=\"ISized\"/>\npublic void Run() { }",
        "a second <inheritdoc>"
    )]
    [InlineData(
        "/// <inheritdoc cref=\"Hidden\"/>\npublic void Run() { }\n/// <summary><see cref=\"Hidden\"/></summary>\ninternal void Hidden() { }",
        "<inheritdoc> takes the documentation of 'C.Hidden()', in which <see> names 'C.Hidden()', which is neither in the reference nor in Microsoft's map of the .NET documentation"
    )]
    [InlineData(
        "/// <inheritdoc cref=\"Hidden\"/>\npublic void Run() { }\n/// <summary>x <u>y</u></summary>\ninternal void Hidden() { }",
        "<inheritdoc> takes the documentation of 'C.Hidden()', in which the reference has no place for <u> here: "
    )]
    public void Inheritdoc_ThatTakesNothing_StopsTheExtractor(string members, string problem)
    {
        using var sources = new Sources($"/// <summary>A class.</summary>\npublic class C\n{{\n{members}\n}}", Library);

        Assert.StartsWith($"File1.cs:4: {problem}", Assert.Single(sources.Fail()), StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(
        "record C;",
        "names nothing to inherit from: the declaration overrides and implements nothing"
    )]
    [InlineData(
        "record struct C;",
        "names nothing to inherit from: the declaration overrides and implements nothing"
    )]
    [InlineData(
        "record C : System.IEquatable<int> { bool System.IEquatable<int>.Equals(int other) => false; }",
        "takes the documentation of 'IEquatable<int>', which has none"
    )]
    public void Record_TakesNothingFromTheInterfaceTheCompilerAdds(string declaration, string problem)
    {
        using var sources = new Sources($"/// <inheritdoc/>\npublic {declaration}");

        Assert.Equal([$"File1.cs:1: <inheritdoc> {problem}"], sources.Fail());
    }

    [Fact]
    public void InheritedCommentWithoutASummary_StopsTheExtractor()
    {
        using var sources = new Sources(
            Library,
            "/// <inheritdoc cref=\"Finder.Find(string)\" path=\"/remarks\"/>\npublic class C;"
        );

        Assert.Equal(["File2.cs:2: the public type 'C' has no <summary>"], sources.Fail());
    }

    [Theory]
    [InlineData("/summary[")]
    [InlineData("/summary/text()")]
    public void InheritedComment_WhosePathIsNoXPathOfTags_StopsTheExtractor(string path)
    {
        using var sources = new Sources(
            $"""
            /// <summary>A class.</summary>
            public class A;

            /// <inheritdoc path="{path}"/>
            public class B : A;

            /// <inheritdoc/>
            public class C : B;

            /// <inheritdoc cref="C"/>
            public class D;
            """
        );

        var ofB = $"<inheritdoc> has the path '{path}', which is no XPath of tags: ";
        var ofC = $"<inheritdoc> takes the documentation of 'B', in which {ofB}";
        var ofD = $"<inheritdoc> takes the documentation of 'C', in which {ofC}";
        Assert.Collection(
            sources.Fail(),
            line => Assert.StartsWith($"File1.cs:4: {ofB}", line, StringComparison.Ordinal),
            line => Assert.StartsWith($"File1.cs:7: {ofC}", line, StringComparison.Ordinal),
            line => Assert.StartsWith($"File1.cs:10: {ofD}", line, StringComparison.Ordinal)
        );
    }

    [Fact]
    public void InheritedComment_OfAPackage_IsTextWhereItNamesWhatHasNoPage()
    {
        using var sources = new Sources(
            """
            /// <summary>A class.</summary>
            public class C : P
            {
                /// <inheritdoc/>
                public override void Run() { }
            }
            """
        ).AddPackage(
            """
            /// <summary>A package's class.</summary>
            public class P
            {
                /// <summary>
                /// Runs <see cref="P"/>, <see cref="P.Run">itself</see>, <see cref="M:Gone.Run"/> and
                /// <see cref="System.Uri"/>.
                /// </summary>
                public virtual void Run() { }
            }
            """
        );

        var read = Assert.Single(sources.Read()["C"].Members ?? []);

        Assert.Equal("Runs [P], itself, [Gone.Run] and Uri.", Told(read));
    }

    [Fact]
    public void InheritedComment_OfAPackage_StopsTheExtractorWhereARequiredReferenceHasNoPage()
    {
        using var sources = new Sources("/// <inheritdoc/>\npublic class C : P;").AddPackage(
            "/// <summary>A class.</summary>\n/// <seealso cref=\"P\"/>\npublic class P;"
        );

        Assert.Equal(
            [
                "File1.cs:1: <inheritdoc> takes the documentation of 'P', in which <seealso> names 'P', which is neither in the reference nor in Microsoft's map of the .NET documentation",
            ],
            sources.Fail()
        );
    }

    [Theory]
    [InlineData("/// <summary>A size.\ninternal delegate void D();")]
    [InlineData("/// <remarks/>\ninternal record D(int Size);", "D.Size")]
    public void CommentThatHoldsNothing_IsNoDocumentation(string declaration, string cref = "D")
    {
        using var sources = new Sources($"/// <inheritdoc cref=\"{cref}\"/>\npublic class C;", declaration);

        Assert.StartsWith(
            $"File1.cs:1: <inheritdoc> takes the documentation of '{cref}', which has none",
            sources.Fail()[0],
            StringComparison.Ordinal
        );
    }

    [Fact]
    public void Delegate_AndExtensionBlock_TakeTheirParameters()
    {
        using var sources = new Sources(
            """
            /// <summary>Handles <paramref name="value"/>.</summary>
            /// <param name="value">The value.</param>
            public delegate void D(int value);

            /// <inheritdoc cref="D"/>
            public delegate void C(int value);

            /// <summary>Extensions.</summary>
            public static class E
            {
                /// <inheritdoc cref="D"/>
                extension(int value)
                {
                    /// <summary>Runs.</summary>
                    public void Run() { }
                }
            }
            """
        );

        var types = sources.Read();

        Assert.Equal("The value.", TextOf(Assert.Single(types["C"].Parameters ?? []).Documentation));
        Assert.Equal("The value.", TextOf(Assert.Single(types["E"].Extensions ?? []).Receiver.Documentation));
    }

    private static string Told(Member member) =>
        string.Join(
            " | ",
            [
                Told(member.Documentation, member.TypeParameters),
                .. (member.Parameters ?? []).Select(item => $"{item.Name}: {TextOf(item.Documentation)}"),
                .. new[] { ("returns", member.Returns), ("value", member.Value) }
                    .Where(item => item.Item2?.Documentation is not null)
                    .Select(item => $"{item.Item1}: {TextOf(item.Item2?.Documentation)}"),
                .. (member.Documentation.Exceptions ?? []).Select(item =>
                    $"{item.Target.Name}: {TextOf(item.Documentation)}"
                ),
            ]
        );

    private static string Told(Documentation documentation, IReadOnlyList<TypeParameter>? typeParameters) =>
        string.Join(
            " | ",
            [
                TextOf(documentation.Summary),
                .. documentation.Remarks is { } remarks ? [$"remarks: {TextOf(remarks)}"] : Array.Empty<string>(),
                .. (typeParameters ?? []).Select(item => $"<{item.Name}>: {TextOf(item.Documentation)}"),
            ]
        );

    /// <summary>Paragraphs as text, with a parameter's name in braces and code in brackets.</summary>
    private static string TextOf(IReadOnlyList<Block>? blocks) =>
        string.Concat(
            (blocks ?? [])
                .Cast<Paragraph>()
                .SelectMany(block => block.Content)
                .Select(inline =>
                    inline switch
                    {
                        Text text => text.Value,
                        InlineCode code => $"[{code.Text}]",
                        ParameterReference parameter => $"{{{parameter.Name}}}",
                        TypeParameterReference parameter => $"{{{parameter.Name}}}",
                        Reference reference => reference.Target.Name,
                        _ => throw new InvalidOperationException($"{inline} has no text here"),
                    }
                )
        );
}
