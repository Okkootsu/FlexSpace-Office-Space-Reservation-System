FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS base
WORKDIR /app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080

FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src
COPY src/FlexSpace.Domain/FlexSpace.Domain.csproj src/FlexSpace.Domain/
COPY src/FlexSpace.Application/FlexSpace.Application.csproj src/FlexSpace.Application/
COPY src/FlexSpace.Infrastructure/FlexSpace.Infrastructure.csproj src/FlexSpace.Infrastructure/
COPY src/FlexSpace.WebApi/FlexSpace.WebApi.csproj src/FlexSpace.WebApi/
RUN dotnet restore src/FlexSpace.WebApi/FlexSpace.WebApi.csproj

COPY src/ src/
RUN dotnet build src/FlexSpace.WebApi/FlexSpace.WebApi.csproj -c Release --no-restore

FROM build AS migrator
RUN dotnet tool install --global dotnet-ef --version 9.0.0
ENV PATH="$PATH:/root/.dotnet/tools"
WORKDIR /src/src/FlexSpace.Infrastructure
ENTRYPOINT ["dotnet", "ef", "database", "update", "--no-build", "--configuration", "Release", "--startup-project", "../FlexSpace.WebApi"]

FROM build AS publish
RUN dotnet publish src/FlexSpace.WebApi/FlexSpace.WebApi.csproj -c Release --no-build -o /app/publish /p:UseAppHost=false

FROM base AS final
WORKDIR /app
COPY --from=publish /app/publish .
ENTRYPOINT ["dotnet", "FlexSpace.WebApi.dll"]
