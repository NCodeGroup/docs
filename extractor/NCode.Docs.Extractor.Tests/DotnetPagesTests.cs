// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Docs.Extractor.Tests;

/// <summary>The extractor finds a .NET type or member's page by its documentation ID.</summary>
public class DotnetPagesTests
{
    private const string Site = "https://learn.microsoft.com/dotnet/api/";

    [Theory]
    [InlineData("N:System.Text", Site + "system.text")]
    [InlineData("T:System.Collections.Generic.List`1", Site + "system.collections.generic.list-1")]
    [InlineData("T:Microsoft.Extensions.Logging.ILogger", Site + "microsoft.extensions.logging.ilogger")]
    [InlineData(
        "M:System.String.Substring(System.Int32)",
        Site + "system.string.substring#system-string-substring(system-int32)"
    )]
    [InlineData("T:N.Gone", null)]
    public void Id_HasItsPage(string id, string? page) => Assert.Equal(page, DotnetPages.Of(id));
}
