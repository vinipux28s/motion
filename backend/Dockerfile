# Stage 1: Build the code using .NET 10
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Copy absolutely everything from your backend folder into the container
COPY . .

# Tell Docker exactly which subfolder the project file is hiding in
RUN dotnet restore "Motion.Api/Motion.Api.csproj"
RUN dotnet publish "Motion.Api/Motion.Api.csproj" -c Release -o /app/publish

# Stage 2: Run the app (Lightweight .NET 10 environment)
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /app/publish .

# Run the compiled API
ENTRYPOINT ["dotnet", "Motion.Api.dll"]