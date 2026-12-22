// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Xml.Linq;

namespace NCode.Docs.Extractor;

/// <summary>What a comment takes through its <c>inheritdoc</c> tag, or why it takes nothing.</summary>
/// <param name="From">The symbol the documentation is from.</param>
/// <param name="Content">The tags, or null with a <paramref name="Problem"/>.</param>
/// <param name="Problem">Why there are none.</param>
internal sealed record InheritedDocumentation(string From, XElement? Content, string? Problem);
