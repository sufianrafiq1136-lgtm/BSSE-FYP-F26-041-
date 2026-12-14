using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SmartPoultry.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddDailyOperationalRecords : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "DailyOperationalRecords",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    BatchId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    RecordDate = table.Column<DateOnly>(type: "date", nullable: false),
                    OpeningBirdCount = table.Column<int>(type: "int", nullable: false),
                    Mortality = table.Column<int>(type: "int", nullable: false),
                    Culling = table.Column<int>(type: "int", nullable: false),
                    BirdsReceived = table.Column<int>(type: "int", nullable: false),
                    BirdsDispatched = table.Column<int>(type: "int", nullable: false),
                    FeedKg = table.Column<decimal>(type: "decimal(12,3)", precision: 12, scale: 3, nullable: true),
                    WaterLitres = table.Column<decimal>(type: "decimal(12,3)", precision: 12, scale: 3, nullable: true),
                    AverageWeightKg = table.Column<decimal>(type: "decimal(10,4)", precision: 10, scale: 4, nullable: true),
                    TemperatureC = table.Column<double>(type: "float", nullable: true),
                    HumidityPercent = table.Column<double>(type: "float", nullable: true),
                    Notes = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    RecordedBy = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DailyOperationalRecords", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DailyOperationalRecords_Batches_BatchId",
                        column: x => x.BatchId,
                        principalTable: "Batches",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DailyOperationalRecords_BatchId_RecordDate",
                table: "DailyOperationalRecords",
                columns: new[] { "BatchId", "RecordDate" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DailyOperationalRecords");
        }
    }
}
