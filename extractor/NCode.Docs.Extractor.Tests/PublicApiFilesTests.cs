// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Text;

namespace NCode.Docs.Extractor.Tests;

/// <summary>A type a PublicAPI file declares and the model lacks stops the extractor.</summary>
public class PublicApiFilesTests
{
    private const string Library =
        "namespace N;\n/// <summary>x</summary>\npublic class A<T>\n{\n/// <summary>x</summary>\npublic class B;\n}";

    [Theory]
    [InlineData("\n")]
    [InlineData("\r\n")]
    public void Types_AreComparedAndMembersAreNot(string newLine)
    {
        using var sources = new Sources(Library);
        Write(
            sources,
            PublicApiFiles.Shipped,
            "#nullable enable\nN.A<T>\nN.A<T>.B\nN.A<T>.A() -> void\nN.Old\n~N.A<T>.extension(string)\n(forwarded, contained in M) N.Moved\n"
                .ReplaceLineEndings(newLine)
        );
        Write(
            sources,
            PublicApiFiles.Unshipped,
            "*REMOVED*N.Old\n\n[X001]N.New\nN.Gone\n".ReplaceLineEndings(newLine)
        );

        PublicApiFiles.Check(Path.Combine(sources.Root, "Library.csproj"), sources.Compile(), sources.Problems);

        Assert.Equal(
            [
                "PublicAPI.Unshipped.txt:3: declares the public type 'N.New', which the reference model of Library.csproj lacks",
                "PublicAPI.Unshipped.txt:4: declares the public type 'N.Gone', which the reference model of Library.csproj lacks",
            ],
            sources.Problems.Lines()
        );
    }

    [Fact]
    public void ProjectWithoutTheFiles_StopsTheExtractor()
    {
        using var sources = new Sources(Library);

        PublicApiFiles.Check(Path.Combine(sources.Root, "Library.csproj"), sources.Compile(), sources.Problems);

        Assert.Equal(
            "Library.csproj: the project has neither PublicAPI.Shipped.txt nor PublicAPI.Unshipped.txt beside it, which say what it makes public",
            Assert.Single(sources.Problems.Lines())
        );
    }

    [Theory]
    [InlineData("")]
    [InlineData("\uFEFF")]
    public void FileThatIsNotUtf8_IsTheOnlyProblem(string mark)
    {
        using var sources = new Sources(Library);
        Write(sources, PublicApiFiles.Shipped, "N.Old\n");
        File.WriteAllBytes(
            Path.Combine(sources.Root, PublicApiFiles.Unshipped),
            [.. Encoding.UTF8.GetBytes($"{mark}*REMOVED*N.Old\nN.Gone"), 0xFF]
        );

        PublicApiFiles.Check(Path.Combine(sources.Root, "Library.csproj"), sources.Compile(), sources.Problems);

        Assert.Equal("PublicAPI.Unshipped.txt: the file isn't valid UTF-8", Assert.Single(sources.Problems.Lines()));
    }

    [Fact]
    public void ByteOrderMark_IsNoPartOfTheFirstType()
    {
        using var sources = new Sources(Library);
        Write(sources, PublicApiFiles.Shipped, "\uFEFFN.A<T>\nN.A<T>.B\n");

        PublicApiFiles.Check(Path.Combine(sources.Root, "Library.csproj"), sources.Compile(), sources.Problems);

        Assert.Empty(sources.Problems.Lines());
    }

    private static void Write(Sources sources, string name, string text) =>
        File.WriteAllText(Path.Combine(sources.Root, name), text);
}
