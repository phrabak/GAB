namespace GABERA.Api.Models;

public sealed class PriceListData
{
    // Ordered groups; null until saved, so the site defaults apply.
    public List<PriceTableData>? Tables { get; set; }
}

public sealed class PriceTableData
{
    // Stable identity of the group, independent of its title and position.
    public string Key { get; set; } = string.Empty;

    // Keyed by language code; empty means the site default title applies.
    public Dictionary<string, string> Title { get; set; } = [];

    public List<PriceRowData> Rows { get; set; } = [];
}

public sealed class PriceRowData
{
    // Keyed by language code.
    public Dictionary<string, string> Label { get; set; } = [];

    // Same in every language, e.g. "100 Kč".
    public string Price { get; set; } = string.Empty;
}
