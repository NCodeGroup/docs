// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Docs.Extractor;

/// <summary>What the readers share about the model's lists.</summary>
internal static class Lists
{
    /// <summary>The list, or null for an empty one, which the model leaves out.</summary>
    public static IReadOnlyList<T>? OrNull<T>(IReadOnlyList<T> list) => list.Count > 0 ? list : null;
}
