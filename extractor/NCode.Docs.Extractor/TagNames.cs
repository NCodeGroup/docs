// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Docs.Extractor;

/// <summary>
/// The names a comment writes its parameters or its type parameters with, for the declaration that takes the comment.
/// </summary>
/// <param name="Tag">The tag that documents one, such as <c>param</c>.</param>
/// <param name="Reference">The tag that names one in a text, such as <c>paramref</c>.</param>
/// <param name="Kept">The name each one has in the declaration, by its name in the comment.</param>
/// <param name="Filled">The type the declaration fills each one with, by its name in the comment.</param>
internal sealed record TagNames(
    string Tag,
    string Reference,
    IReadOnlyDictionary<string, string> Kept,
    IReadOnlyDictionary<string, string> Filled
);
