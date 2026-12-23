use super::*;
mod architecture;
pub mod avatar;
pub mod learning;
pub fn run(j: &Job) -> Result<Product> {
    match j.id.as_str() {
        "avatar" => avatar::create(j),
        "architecture" => architecture::create(j),
        "game-anything" => learning::create(j),
        _ => bail!("Unknown tool {}", j.id),
    }
}
