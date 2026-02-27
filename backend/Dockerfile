FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY ["Motion.Api.csproj", "./"]
RUN dotnet restore "Motion.Api.csproj"
COPY . .
RUN dotnet publish "Motion.Api.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "Motion.Api.dll"]