namespace GABERA.Api.Models;

public sealed class PriceListData
{
    // Table key to rows; null until saved, so the site defaults apply.
    public Dictionary<string, List<PriceRowData>>? Tables { get; set; }
}

public sealed class PriceRowData
{
    // Keyed by language code.
    public Dictionary<string, string> Label { get; set; } = [];

    // Same in every language, e.g. "100,- Kč".
    public string Price { get; set; } = string.Empty;
}
