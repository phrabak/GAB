using System.Xml.Linq;
using GABERA.Api.Models;

namespace GABERA.Api.Services;

public sealed class PriceListStore
{
    private readonly string _path;
    private readonly object _lock = new();

    public PriceListStore(IHostEnvironment env)
    {
        _path = Path.Combine(env.ContentRootPath, "pricelist.xml");
    }

    public void Save(PriceListData data)
    {
        var doc = new XDocument(
            new XElement("priceList",
                data.Tables is null ? null : new XElement("tables",
                    data.Tables.Select((table, tableIndex) => new XElement("table",
                        new XAttribute("key", table.Key),
                        new XAttribute("index", tableIndex),
                        table.Title.Select(XmlLang.Element("title")),
                        table.Rows.Select((row, index) => new XElement("row",
                            new XAttribute("index", index),
                            row.Label.Select(XmlLang.Element("label")),
                            new XElement("price", row.Price))))))));

        lock (_lock)
        {
            var tmp = _path + ".tmp";
            doc.Save(tmp);
            File.Move(tmp, _path, overwrite: true);
        }
    }

    // Returns null tables when nothing has been saved yet, so the site defaults apply.
    public PriceListData Load()
    {
        lock (_lock)
        {
            if (!File.Exists(_path)) return new PriceListData();

            var root = XDocument.Load(_path).Root!;
            return new PriceListData
            {
                Tables = root.Element("tables")?.Elements("table")
                    .Where(table => !string.IsNullOrEmpty((string?)table.Attribute("key")))
                    .OrderBy(table => (int?)table.Attribute("index") ?? int.MaxValue)
                    .Select(table => new PriceTableData
                    {
                        Key = (string)table.Attribute("key")!,
                        Title = XmlLang.Read(table, "title"),
                        Rows = table.Elements("row")
                            .OrderBy(row => (int?)row.Attribute("index") ?? int.MaxValue)
                            .Select(row => new PriceRowData
                            {
                                Label = XmlLang.Read(row, "label"),
                                Price = row.Element("price")?.Value ?? string.Empty
                            })
                            .ToList()
                    })
                    .ToList()
            };
        }
    }
}
