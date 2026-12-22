// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Text.Json;

namespace NCode.Docs.Extractor.Tests;

/// <summary>A documentation comment is read as structured content.</summary>
public class DocumentationTests
{
    [Theory]
    [InlineData(
        "Reads   <c>a  b</c>\n/// and <b>all</b> of <i>it</i>.",
        """[{"kind":"paragraph","content":[{"kind":"text","text":"Reads "},{"kind":"code","text":"a b"},{"kind":"text","text":" and "},{"kind":"strong","content":[{"kind":"text","text":"all"}]},{"kind":"text","text":" of "},{"kind":"emphasis","content":[{"kind":"text","text":"it"}]},{"kind":"text","text":"."}]}]"""
    )]
    [InlineData(
        "<see cref=\"System.Collections.Generic.List{T}.Add(T)\"/><see cref=\"T:System.Int32\">a number</see>",
        """[{"kind":"paragraph","content":[{"kind":"see","target":{"id":"M:System.Collections.Generic.List`1.Add(`0)","name":"List<T>.Add(T)"}},{"kind":"see","target":{"id":"T:System.Int32","name":"int"},"content":[{"kind":"text","text":"a number"}]}]}]"""
    )]
    [InlineData(
        "<see langword=\"null\"/><br/><see href=\"/a/?b=1&amp;c=2\"/><a href=\"/b/\">B</a>",
        """[{"kind":"paragraph","content":[{"kind":"keyword","text":"null"},{"kind":"break"},{"kind":"link","href":"/a/?b=1&c=2"},{"kind":"link","href":"/b/","content":[{"kind":"text","text":"B"}]}]}]"""
    )]
    [InlineData(
        "<paramref name=\"size\"/><typeparamref name=\"T\"/>",
        """[{"kind":"paragraph","content":[{"kind":"paramref","name":"size"},{"kind":"typeparamref","name":"T"}]}]"""
    )]
    [InlineData(
        "One.<para>Two.</para>\n/// Three.",
        """[{"kind":"paragraph","content":[{"kind":"text","text":"One."}]},{"kind":"paragraph","content":[{"kind":"text","text":"Two."}]},{"kind":"paragraph","content":[{"kind":"text","text":"Three."}]}]"""
    )]
    [InlineData(
        "<code lang=\"json\">\n///   {\n///     \"a\": 1 &lt; 2\n///\n///   }\n/// </code>",
        """[{"kind":"codeBlock","language":"json","text":"{\n  \"a\": 1 < 2\n\n}"}]"""
    )]
    [InlineData(
        "<code lang=\"json\">\r\n///   {\r\n///     \"a\": 1 &lt; 2\r\n///\r\n///   }\r\n/// </code>",
        """[{"kind":"codeBlock","language":"json","text":"{\n  \"a\": 1 < 2\n\n}"}]"""
    )]
    [InlineData("<code><!" + "[CDATA[a < b]]></code>", """[{"kind":"codeBlock","text":"a < b"}]""")]
    [InlineData(
        "<list type=\"table\"><listheader><term>A</term><description>B</description></listheader><item><term>1</term><description>2</description></item></list>",
        """[{"kind":"list","style":"table","header":{"term":[{"kind":"paragraph","content":[{"kind":"text","text":"A"}]}],"description":[{"kind":"paragraph","content":[{"kind":"text","text":"B"}]}]},"items":[{"term":[{"kind":"paragraph","content":[{"kind":"text","text":"1"}]}],"description":[{"kind":"paragraph","content":[{"kind":"text","text":"2"}]}]}]}]"""
    )]
    [InlineData(
        "<list><item>One</item></list>",
        """[{"kind":"list","style":"bullet","items":[{"description":[{"kind":"paragraph","content":[{"kind":"text","text":"One"}]}]}]}]"""
    )]
    [InlineData(
        "Not <!-- shown --> here.",
        """[{"kind":"paragraph","content":[{"kind":"text","text":"Not "},{"kind":"text","text":" here."}]}]"""
    )]
    public void Content_IsStructured(string remarks, string expected)
    {
        using var sources = new Sources(
            $"/// <summary>A type.</summary>\n/// <remarks>{remarks}</remarks>\npublic class A<T>;"
        );

        var read = sources.Read()["A"].Documentation.Remarks;

        Assert.Equal(expected, JsonSerializer.Serialize(read, Program.Json));
    }

    [Fact]
    public void Tags_GoToTheEntriesTheyDescribe()
    {
        using var sources = new Sources(
            """
            /// <summary>A delegate.</summary>
            /// <typeparam name="T">The type.</typeparam>
            /// <param name="value">The value.</param>
            /// <returns>The result.</returns>
            /// <exception cref="System.ArgumentException">Never.</exception>
            /// <exception cref="System.FormatException"/>
            /// <example>One.</example>
            /// <example>Two.</example>
            /// <seealso cref="B"/>
            /// <seealso href="/guide/">the guide</seealso>
            public delegate T A<T>(T value);

            /// <inheritdoc cref="A{T}" path="/summary"/>
            public class B
            {
                /// <summary>A property.</summary>
                /// <value>The size.</value>
                public int Size { get; set; }
            }
            """
        );

        var types = sources.Read();

        Assert.Equal("The type.", TextOf(Assert.Single(types["A"].TypeParameters ?? []).Documentation));
        Assert.Equal("The value.", TextOf(Assert.Single(types["A"].Parameters ?? []).Documentation));
        Assert.Equal("The result.", TextOf(types["A"].Returns?.Documentation));
        Assert.Equal(["One.", "Two."], (types["A"].Documentation.Examples ?? []).Select(TextOf));
        Assert.Equal(
            [("T:System.ArgumentException", "Never."), ("T:System.FormatException", "")],
            (types["A"].Documentation.Exceptions ?? []).Select(item => (item.Target.Id, TextOf(item.Documentation)))
        );
        Assert.Equal(
            ["T:B", "/guide/"],
            (types["A"].Documentation.SeeAlso ?? []).Select(item => item.Target?.Id ?? item.Href)
        );
        Assert.Equal(new InheritDoc("A{T}", "/summary"), types["B"].Documentation.Inheritdoc);
        Assert.Equal("The size.", TextOf(Assert.Single(types["B"].Members ?? []).Value?.Documentation));
    }

    [Theory]
    [InlineData("<summary>x</sumary>", "File1.cs:1: the documentation comment cannot be read: ")]
    [InlineData("<summary>x</summary><summary>y</summary>", "File1.cs:1: a second <summary>")]
    [InlineData(
        "<summary>x</summary>\n/// <param name=\"b\">y</param>",
        "File1.cs:2: <param name=\"b\"> describes nothing this declaration has"
    )]
    [InlineData(
        "<summary>x</summary>\n/// <returns>y</returns>",
        "File1.cs:2: <returns> describes nothing this declaration has"
    )]
    [InlineData("<summary>x</summary>\n/// <param>y</param>", "File1.cs:2: <param> has no name")]
    [InlineData("<summary>x</summary>\n/// <exception>y</exception>", "File1.cs:2: <exception> has no cref")]
    [InlineData(
        "<summary>x</summary>\n/// <seealso>y</seealso>",
        "File1.cs:2: <seealso> has neither a cref nor an href"
    )]
    [InlineData(
        "<summary>x</summary>\n/// <include file=\"a.xml\" path=\"/a\"/>",
        "File1.cs:2: the reference has no place for <include> here: it reads summary, "
    )]
    [InlineData("<summary>x</summary>\n/// y", "File1.cs:2: text outside a tag: write it in <summary> or <remarks>")]
    [InlineData("<summary><u>x</u> y</summary>", "File1.cs:1: the reference has no place for <u> here: ")]
    [InlineData("<summary><c>x<b/></c></summary>", "File1.cs:1: the reference has no place for <b> here: ")]
    [InlineData("<summary>x <see/></summary>", "File1.cs:1: <see> names nothing")]
    [InlineData("<summary>x<code> </code></summary>", "File1.cs:1: <code> holds no code")]
    [InlineData(
        "<summary>x<list type=\"dots\"/></summary>",
        "File1.cs:1: <list type=\"dots\">: a list's type is bullet, number or table"
    )]
    [InlineData("<summary>x<list>y</list></summary>", "File1.cs:1: text in <list> outside its tags")]
    [InlineData("<summary>x<list><para/></list></summary>", "File1.cs:1: the reference has no place for <para> here: ")]
    [InlineData(
        "<summary>x<list><item><term>y</term><c>z</c></item></list></summary>",
        "File1.cs:1: the reference has no place for <c> here: "
    )]
    [InlineData("<remarks>x</remarks>", "File1.cs:2: the public type 'A' has no <summary>")]
    [InlineData("<summary> </summary>", "File1.cs:2: the public type 'A' has no <summary>")]
    public void Comment_ThatTheReferenceCannotShow_StopsTheExtractor(string comment, string problem)
    {
        using var sources = new Sources($"/// {comment}\npublic class A;");

        Assert.StartsWith(problem, sources.Fail()[0], StringComparison.Ordinal);
    }

    private static string TextOf(IReadOnlyList<Block>? blocks) =>
        string.Concat(
            (blocks ?? [])
                .OfType<Paragraph>()
                .SelectMany(block => block.Content)
                .OfType<Text>()
                .Select(text => text.Value)
        );
}
